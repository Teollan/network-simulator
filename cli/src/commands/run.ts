import { runScenario } from '@netsim/core/scenario/runScenario';
import {
  CliError,
  EXIT_CODE,
} from '@netsim/cli/errors';
import {
  readScenario,
  writeJson,
  type WriteOptions,
} from '@netsim/cli/io';

export const REPORT_NAMES = ['traffic', 'messages', 'drops', 'farthest'] as const;

type ReportName = typeof REPORT_NAMES[number];

export function parseReportNames(value: string | undefined): ReportName[] {
  if (!value) {
    return [...REPORT_NAMES];
  }

  const names = value.split(',').map((name) => name.trim());
  const unknown = names.filter((name) => !(REPORT_NAMES as readonly string[]).includes(name));

  if (unknown.length) {
    throw new CliError(`Unknown report: ${unknown.join(', ')} (expected ${REPORT_NAMES.join(', ')})`, EXIT_CODE.USAGE);
  }

  return names as ReportName[];
}

export function run(path: string, reports: ReportName[], output: WriteOptions) {
  const scenario = readScenario(path);
  const result = runScenario(scenario);

  writeJson({
    seed: scenario.seed,
    simulation: scenario.simulation,
    run: result.run,
    ...Object.fromEntries(reports.map((name) => [name, result[name]])),
  }, output);
}
