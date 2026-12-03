import { buildScenarioNetwork } from '@km/core/scenario/runScenario';
import {
  readScenario,
  writeJson,
  type WriteOptions,
} from '../io.ts';

export function topology(path: string, output: WriteOptions) {
  const network = buildScenarioNetwork(readScenario(path));

  writeJson({
    nodes: network.getNodes(),
    links: network.getLinks(),
  }, output);
}
