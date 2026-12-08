import {
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { z } from 'zod';
import {
  scenarioSchema,
  type Scenario,
} from '@netsim/core/scenario/scenario.schema';
import { CliError } from '@netsim/cli/errors';

export function readScenario(path: string): Scenario {
  let json: unknown;

  try {
    json = JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    throw new CliError(`Can't read ${path}: ${error instanceof Error ? error.message : String(error)}`);
  }

  const result = scenarioSchema.safeParse(json);

  if (!result.success) {
    throw new CliError(`${path} is not a valid scenario:\n${z.prettifyError(result.error)}`);
  }

  return result.data;
}

export interface WriteOptions {
  out?: string;
  pretty: boolean;
}

export function writeJson(data: unknown, { out, pretty }: WriteOptions) {
  const json = `${JSON.stringify(data, null, pretty ? 2 : undefined)}\n`;

  if (out) {
    writeFileSync(out, json);
  } else {
    process.stdout.write(json);
  }
}
