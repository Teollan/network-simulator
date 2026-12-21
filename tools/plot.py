"""Plots a sweep's results.csv: one line per stack, the mean over seeds with their min-max range as a band.

--x picks the swept setting on the x axis. Every other setting that varies in the CSV splits the figures,
so each figure holds one value of it (named in the file name and the subtitle).

Needs matplotlib (tools/requirements.txt):
    tools/.venv/bin/python tools/plot.py tools/out/packet-size/results.csv
"""

import argparse
import csv
import itertools
import statistics
from collections import defaultdict
from pathlib import Path

import matplotlib

matplotlib.use('Agg')

import matplotlib.pyplot as plt  # noqa: E402 - the backend has to be picked first
from matplotlib.ticker import FuncFormatter, NullLocator  # noqa: E402

STACKS = {
    'stack::tcp/ipv4': ('TCP / IPv4', '#257de0', 'o'),
    'stack::udp/ipv4': ('UDP / IPv4', '#f47230', 'o'),
    'stack::tcp/x25': ('TCP / X.25', '#00b894', 'o'),
    'stack::udp/x25': ('UDP / X.25', '#f2a600', 'o'),
}

TEXT_PRIMARY = '#191919'
TEXT_SECONDARY = '#666666'
GRID = '#e5e5e5'

SETTINGS = {
    'packet_size': (
        'Packet size (MTU), bytes',
        lambda value: f'MTU {value} B',
        lambda value: f'mtu{value}'
    ),
    'message_size': (
        'Message size, bytes',
        lambda value: f'messages of {value} B',
        lambda value: f'msg{value}'
    ),
    'ber_scale': (
        "Bit error rate, × the scenario's",
        lambda value: f'bit error rate ×{value:g}',
        lambda value: f'ber{value:g}'
    ),
}


def per_message(column):
    return lambda row: row[column] / row['messages_sent'] if row['messages_sent'] else None


def column(name, scale=1.0):
    return lambda row: row[name] * scale if row[name] is not None else None


# name -> (title, [(panel title, y label, value)])
FIGURES = {
    'latency': ('Delivery time of the measured messages', [
        ('Median', 'ms', column('latency_median')),
        ('90th percentile', 'ms', column('latency_p90')),
    ]),
    'delivery': ('Measured messages delivered by the end of the run', [
        (None, '%', column('delivery_ratio', 100)),
    ]),
    'packets': ('Packets the sources sent per message, retransmissions included', [
        ('Data', 'packets', column('data_packets_per_message')),
        ('Control', 'packets', column('control_packets_per_message')),
    ]),
    'service': ('Service traffic per byte of information', [
        (None, 'service bytes / information byte', column('service_ratio')),
    ]),
    'link-traffic': ('Bytes the links carried per message sent', [
        ('Data packets', 'bytes', per_message('transmitted_data_bytes')),
        ('Control packets', 'bytes', per_message('transmitted_control_bytes')),
        ('Link frames without a packet', 'bytes', per_message('transmitted_link_bytes')),
    ]),
}


def parse(value: str):
    if value == '':
        return None

    for cast in (int, float):
        try:
            return cast(value)
        except ValueError:
            pass

    return value


def read_rows(path: Path) -> list[dict]:
    with path.open(newline='') as file:
        return [{key: parse(value) for key, value in row.items()} for row in csv.DictReader(file)]


def style_axes(ax, x: str, xs: list):
    for side in ('top', 'right'):
        ax.spines[side].set_visible(False)

    for side in ('left', 'bottom'):
        ax.spines[side].set_color(GRID)

    ax.tick_params(colors=TEXT_SECONDARY, labelsize=9)
    ax.grid(axis='y', color=GRID, linewidth=1)
    ax.set_axisbelow(True)

    numeric = sorted(value for value in xs if isinstance(value, (int, float)))

    # powers of two and error-rate factors spread out evenly on a log axis
    if numeric and numeric[0] > 0 and numeric[-1] / numeric[0] >= 8:
        ax.set_xscale('log', base=2 if x != 'ber_scale' else 10)
        ax.set_xticks(numeric)
        ax.xaxis.set_minor_locator(NullLocator())
        ax.xaxis.set_major_formatter(FuncFormatter(lambda value, _: f'{value:g}'))


def label_line_ends(ax, ends: list[tuple[float, float, str]]):
    """Names every line at its right end; labels that would collide are spread apart on leader lines."""
    if not ends:
        return

    ax.autoscale_view()
    fig = ax.figure
    min_gap = 13  # px
    placed = sorted(((ax.transData.transform((x, y))[1], x, y, label) for x, y, label in ends))

    targets = [placed[0][0]]

    for display_y, *_ in placed[1:]:
        targets.append(max(display_y, targets[-1] + min_gap))

    for (display_y, x, y, label), target in zip(placed, targets):
        shift = (target - display_y) * 72 / fig.dpi  # px -> pt

        ax.annotate(
            label, xy=(x, y), xytext=(10, shift), textcoords='offset points',
            va='center', fontsize=8.5, color=TEXT_PRIMARY, annotation_clip=False,
            arrowprops={'arrowstyle': '-', 'color': TEXT_SECONDARY, 'linewidth': 0.75,
                        'shrinkA': 0, 'shrinkB': 3} if abs(shift) > 1 else None,
        )


def plot_figure(name: str, rows: list[dict], x: str, fixed: dict, out_dir: Path, image_format: str) -> Path:
    title, panels = FIGURES[name]
    stacks = [stack for stack in STACKS if any(row['stack'] == stack for row in rows)]
    xs = sorted({row[x] for row in rows})
    seeds = len({row['seed'] for row in rows})

    fig, axes = plt.subplots(1, len(panels), figsize=(4.6 * len(panels) + 0.8, 4), squeeze=False)

    for ax, (panel_title, y_label, value) in zip(axes[0], panels):
        ends = []

        for stack in stacks:
            label, color, marker = STACKS[stack]
            values = defaultdict(list)

            for row in rows:
                if row['stack'] == stack and (measured := value(row)) is not None:
                    values[row[x]].append(measured)

            points = sorted(values.items())

            if not points:
                continue

            px = [point for point, _ in points]
            means = [statistics.fmean(samples) for _, samples in points]

            ax.fill_between(px, [min(samples) for _, samples in points], [max(samples) for _, samples in points],
                            color=color, alpha=0.15, linewidth=0)
            ax.plot(px, means, color=color, linewidth=2, solid_joinstyle='round', solid_capstyle='round',
                    marker=marker, markersize=6, markeredgecolor='white', markeredgewidth=1.5, label=label)
            ends.append((px[-1], means[-1], label))

        style_axes(ax, x, xs)
        ax.set_ylim(bottom=0)
        ax.set_xlabel(SETTINGS.get(x, (x,))[0], color=TEXT_SECONDARY, fontsize=9)
        ax.set_ylabel(y_label, color=TEXT_SECONDARY, fontsize=9)

        if panel_title:
            ax.set_title(panel_title, color=TEXT_PRIMARY, fontsize=10, loc='left')

        label_line_ends(ax, ends)

    subtitle = ', '.join([SETTINGS[setting][1](value) for setting, value in fixed.items()]
                         + [f'mean of {seeds} seed{"s" if seeds > 1 else ""}, band = min-max'])

    fig.suptitle(title, x=0.01, y=0.98, ha='left', color=TEXT_PRIMARY, fontsize=12)
    fig.text(0.01, 0.9, subtitle, ha='left', color=TEXT_SECONDARY, fontsize=9)

    handles, labels = axes[0][0].get_legend_handles_labels()

    if len(handles) > 1:
        fig.legend(handles, labels, loc='upper left', ncol=len(handles), frameon=False, fontsize=9,
                   labelcolor=TEXT_PRIMARY, bbox_to_anchor=(0.0, 0.88), handlelength=1.6)

    # the line-end labels are part of the axes' bounds, so tight_layout leaves room for them
    fig.tight_layout(rect=(0, 0, 1, 0.8))

    suffix = ''.join(f'_{SETTINGS[setting][2](value)}' for setting, value in fixed.items())
    path = out_dir / f'{name}{suffix}.{image_format}'
    fig.savefig(path, dpi=150, facecolor='white')
    plt.close(fig)

    return path


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('results', type=Path, help="a sweep's results.csv")
    parser.add_argument('--x', choices=list(SETTINGS), default='packet_size', help='the setting on the x axis')
    parser.add_argument('--out', type=Path, default=None, help='default: figures/ next to the CSV')
    parser.add_argument('--format', default='png', choices=['png', 'svg', 'pdf'])
    parser.add_argument('--figures', default=','.join(FIGURES), help=f'comma-separated, of {", ".join(FIGURES)}')
    args = parser.parse_args()

    rows = read_rows(args.results)
    out_dir = args.out or args.results.parent / 'figures'
    out_dir.mkdir(parents=True, exist_ok=True)

    if not rows:
        parser.error(f'{args.results} has no rows')

    # every other setting that varies splits the figures
    split_by = [setting for setting in SETTINGS if setting != args.x and len({row[setting] for row in rows}) > 1]
    combinations = itertools.product(*(sorted({row[setting] for row in rows}, key=str) for setting in split_by))

    for combination in combinations:
        fixed = dict(zip(split_by, combination))
        subset = [row for row in rows if all(row[setting] == value for setting, value in fixed.items())]

        for name in args.figures.split(','):
            print(plot_figure(name, subset, args.x, fixed, out_dir, args.format))


if __name__ == '__main__':
    main()
