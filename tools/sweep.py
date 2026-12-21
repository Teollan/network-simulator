"""Runs a scenario over a grid of settings through the CLI and collects one CSV row per run.

The grid is the product of stacks x packet sizes x message sizes x bit error rate scales x seeds.
Every run keeps the base scenario's topology (its seed is pinned), so seeds only change the traffic and the errors.

Messages sent after --measure-until keep loading the network, but only the ones sent before it are measured,
so the end of the run doesn't cut off the slow ones: the run goes on until --run-until to let them drain.

Standard library only:
    python3 tools/sweep.py --packet-sizes 64,128,256 --seeds 1,2,3 --out tools/out/packet-size
"""

import argparse
import copy
import csv
import itertools
import json
import os
import statistics
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CLI = ROOT / 'cli' / 'src' / 'main.ts'

STACKS = ['stack::tcp/ipv4', 'stack::udp/ipv4', 'stack::tcp/x25', 'stack::udp/x25']
# UDP doesn't split messages, so a UDP run fails as soon as a message doesn't fit into one packet
DEFAULT_STACKS = ['stack::tcp/ipv4', 'stack::tcp/x25']

INPUT_COLUMNS = ['stack', 'transport', 'network', 'packet_size', 'message_size', 'ber_scale', 'seed']


def parse_list(cast):
    return lambda text: [cast(item) for item in text.split(',') if item]


def parse_stacks(text: str) -> list[str]:
    stacks = [item if item.startswith('stack::') else f'stack::{item}' for item in text.split(',') if item]

    for stack in stacks:
        if stack not in STACKS:
            raise argparse.ArgumentTypeError(f'unknown stack {stack}, expected one of {", ".join(STACKS)}')

    return stacks


def make_scenario(base: dict, stack: str, packet_size: int, message_size: int | None, ber_scale: float,
                  seed: int, run_until: float) -> dict:
    scenario = copy.deepcopy(base)

    # same network in every run: the topology's own seed, if any, else the base scenario's
    scenario['topology'].setdefault('seed', base['seed'])
    scenario['seed'] = seed

    simulation = scenario['simulation']
    simulation['stackId'] = stack
    simulation['maxPacketSize'] = packet_size
    simulation['runUntil'] = run_until

    for action in scenario['topology']['actions']:
        if action['kind'] == 'assign-bit-error-rate':
            action['options']['value'] *= ber_scale

    if message_size is not None:
        for generator in scenario['traffic']['generators']:
            if 'size' in generator:
                generator['size'] = {'kind': 'constant', 'size': message_size}

    return scenario


def describe_message_size(base: dict) -> int | str:
    sizes = {
        json.dumps(generator['size'], sort_keys=True)
        for generator in base['traffic']['generators'] if 'size' in generator
    }

    if len(sizes) == 1:
        size = json.loads(sizes.pop())

        if size.get('kind') == 'constant':
            return size['size']

    return 'mixed'


def percentile(values: list[float], share: float) -> float:
    ordered = sorted(values)

    return ordered[min(len(ordered) - 1, int(share * len(ordered)))]


def flatten(prefix: str, value, row: dict):
    if isinstance(value, dict):
        for key, inner in value.items():
            flatten(f'{prefix}_{key}' if prefix else key, inner, row)
    else:
        row[prefix] = value


def summarize(report: dict, measure_until: float) -> dict:
    messages = report['messages']
    measured = [message for message in messages if message['sentAt'] < measure_until]
    latencies = [
        message['deliveredAt'] - message['sentAt']
        for message in measured if message['deliveredAt'] is not None
    ]

    row = {
        'events': report['run']['events'],
        'pending_events': report['run']['pendingEvents'],
        'messages_sent': len(messages),
        'measured': len(measured),
        'measured_delivered': len(latencies),
        'delivery_ratio': len(latencies) / len(measured) if measured else None,
        'latency_mean': statistics.fmean(latencies) if latencies else None,
        'latency_median': statistics.median(latencies) if latencies else None,
        'latency_p90': percentile(latencies, 0.9) if latencies else None,
        'latency_max': max(latencies) if latencies else None,
    }

    traffic = dict(report['traffic'])
    # the report's `delivered` counts packets, not messages
    traffic['delivered_packets'] = traffic.pop('delivered')
    flatten('', traffic, row)

    sent = len(messages)
    row['data_packets_per_message'] = row['originated_data_packets'] / sent if sent else None
    row['control_packets_per_message'] = row['originated_control_packets'] / sent if sent else None
    row['service_ratio'] = row['serviceBytes'] / row['informationBytes'] if row['informationBytes'] else None

    row['drops_total'] = report['drops']['total']
    flatten('drops', report['drops']['byReason'], row)

    return row


def run(scenario_file: Path, report_file: Path):
    result = subprocess.run(
        ['node', str(CLI), 'run', str(scenario_file), '-o', str(report_file)],
        cwd=ROOT, capture_output=True, text=True,
    )

    if result.returncode != 0:
        raise RuntimeError(f'{scenario_file.name}: {result.stderr.strip()}')


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('scenario', nargs='?', type=Path, default=ROOT / 'scenarios' / 'default.json',
                        help='base scenario (default: scenarios/default.json)')
    parser.add_argument('--out', type=Path, default=ROOT / 'tools' / 'out' / 'sweep',
                        help='directory for the scenarios, the reports and results.csv')
    parser.add_argument('--stacks', type=parse_stacks, default=DEFAULT_STACKS,
                        help='comma-separated, of tcp/ipv4, udp/ipv4, tcp/x25, udp/x25 (default: the TCP ones)')
    parser.add_argument('--packet-sizes', type=parse_list(int), default=[64, 128, 256, 512, 1024],
                        help='MTUs in bytes')
    parser.add_argument('--message-sizes', type=parse_list(int), default=None,
                        help="bytes, replaces every generator's size (default: the scenario's own sizes)")
    parser.add_argument('--ber-scales', type=parse_list(float), default=[1.0],
                        help="factors for the scenario's bit error rates (0 turns errors off)")
    parser.add_argument('--seeds', type=parse_list(int), default=[1, 2, 3])
    parser.add_argument('--measure-until', type=float, default=None,
                        help="ms, only messages sent before it are measured (default: the scenario's runUntil)")
    parser.add_argument('--run-until', type=float, default=None,
                        help='ms (default: twice --measure-until)')
    parser.add_argument('--jobs', type=int, default=os.cpu_count() or 1)
    args = parser.parse_args()

    base = json.loads(args.scenario.read_text())
    measure_until = args.measure_until or base['simulation']['runUntil']
    run_until = args.run_until or 2 * measure_until

    if run_until < measure_until:
        parser.error('--run-until must not be less than --measure-until')

    scenarios_dir = args.out / 'scenarios'
    reports_dir = args.out / 'reports'
    scenarios_dir.mkdir(parents=True, exist_ok=True)
    reports_dir.mkdir(parents=True, exist_ok=True)

    grid = list(itertools.product(args.stacks, args.packet_sizes, args.message_sizes or [None], args.ber_scales,
                                  args.seeds))
    runs = []

    for stack, packet_size, message_size, ber_scale, seed in grid:
        transport, network = stack.removeprefix('stack::').split('/')
        name = f'{transport}-{network}_mtu{packet_size}_msg{message_size or "base"}_ber{ber_scale:g}_seed{seed}'
        scenario_file = scenarios_dir / f'{name}.json'
        scenario = make_scenario(base, stack, packet_size, message_size, ber_scale, seed, run_until)
        scenario_file.write_text(json.dumps(scenario, indent=2))

        runs.append(({
            'stack': stack,
            'transport': transport,
            'network': network,
            'packet_size': packet_size,
            'message_size': message_size if message_size is not None else describe_message_size(base),
            'ber_scale': ber_scale,
            'seed': seed,
        }, scenario_file, reports_dir / f'{name}.json'))

    print(f'{len(runs)} runs on {args.jobs} jobs, measuring until {measure_until:g} ms, running until {run_until:g} ms',
          file=sys.stderr)

    # in grid order, whatever order the runs finish in
    rows: list[dict | None] = [None] * len(runs)
    failures = []

    with ThreadPoolExecutor(max_workers=args.jobs) as pool:
        futures = {pool.submit(run, scenario_file, report_file): index
                   for index, (_, scenario_file, report_file) in enumerate(runs)}

        for done, future in enumerate(as_completed(futures), 1):
            index = futures[future]
            inputs, _, report_file = runs[index]

            try:
                future.result()
                rows[index] = inputs | summarize(json.loads(report_file.read_text()), measure_until)
            except Exception as error:  # noqa: BLE001 - one broken run shouldn't lose the rest
                failures.append(str(error))

            print(f'\r{done}/{len(runs)}', end='', file=sys.stderr)

    print(file=sys.stderr)

    rows = [row for row in rows if row is not None]

    columns = INPUT_COLUMNS + [column for column in rows[0] if column not in INPUT_COLUMNS] if rows else INPUT_COLUMNS
    results_file = args.out / 'results.csv'

    with results_file.open('w', newline='') as file:
        writer = csv.DictWriter(file, fieldnames=columns)
        writer.writeheader()
        writer.writerows(rows)

    print(f'{len(rows)} rows -> {results_file.relative_to(ROOT) if results_file.is_relative_to(ROOT) else results_file}',
          file=sys.stderr)

    for failure in failures:
        print(f'FAILED {failure}', file=sys.stderr)

    sys.exit(1 if failures else 0)


if __name__ == '__main__':
    main()
