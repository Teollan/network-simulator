#!/usr/bin/env node
import { parseArgs } from 'node:util';
import {
  parseReportNames,
  REPORT_NAMES,
  run,
} from '@netsim/cli/commands/run';
import { topology } from '@netsim/cli/commands/topology';
import {
  CliError,
  EXIT_CODE,
} from '@netsim/cli/errors';

const USAGE = `Usage: km-sim <command> [options]

Commands:
  run <scenario.json>        run a scenario and write its reports as JSON
  topology <scenario.json>   write the nodes and links the scenario's topology builds

Options:
  -o, --out <file>           write to a file instead of stdout
  -r, --report <names>       run: comma-separated reports to include (${REPORT_NAMES.join(', ')}), all by default
      --pretty               indent the JSON
  -h, --help                 show this help
`;

function main(argv: string[]) {
  const { positionals, values } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      out: {
        type: 'string',
        short: 'o',
      },
      report: {
        type: 'string',
        short: 'r',
      },
      pretty: { type: 'boolean' },
      help: {
        type: 'boolean',
        short: 'h',
      },
    },
  });

  const [command, ...args] = positionals;

  if (values.help || !command) {
    process.stdout.write(USAGE);

    return;
  }

  const output = {
    out: values.out,
    pretty: values.pretty ?? false,
  };

  const requireScenarioPath = () => {
    if (args.length !== 1) {
      throw new CliError(`${command} expects exactly one scenario file\n\n${USAGE}`, EXIT_CODE.USAGE);
    }

    return args[0];
  };

  switch (command) {
    case 'run':
      run(requireScenarioPath(), parseReportNames(values.report), output);
      break;

    case 'topology':
      topology(requireScenarioPath(), output);
      break;

    default:
      throw new CliError(`Unknown command: ${command}\n\n${USAGE}`, EXIT_CODE.USAGE);
  }
}

try {
  main(process.argv.slice(2));
} catch (error) {
  const isUsage = error instanceof CliError
    ? error.exitCode === EXIT_CODE.USAGE
    : (error as { code?: string }).code?.startsWith('ERR_PARSE_ARGS');

  process.stderr.write(`km-sim: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = isUsage ? EXIT_CODE.USAGE : EXIT_CODE.FAILURE;
}
