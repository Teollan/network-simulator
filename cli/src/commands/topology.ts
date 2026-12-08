import { buildScenarioNetwork } from '@netsim/core/scenario/runScenario';
import {
  readScenario,
  writeJson,
  type WriteOptions,
} from '@netsim/cli/io';

export function topology(path: string, output: WriteOptions) {
  const network = buildScenarioNetwork(readScenario(path));

  writeJson({
    nodes: network.getNodes(),
    links: network.getLinks(),
  }, output);
}
