import type { Topology } from '@netsim/core/network/Topology';
import { NODE_TYPE } from '@netsim/core/network/node/Node.constants';
import type { TrafficGeneratorConfig } from '@netsim/core/traffic/generator/generator.typedefs';
import {
  DEFAULT_MESSAGE_RATE,
  DEFAULT_MESSAGE_SIZE,
} from '@netsim/core/traffic/traffic.constants';

export const makeDefaultTraffic = (network: Topology): TrafficGeneratorConfig[] => {
  const workstations = network.getNodes({ type: NODE_TYPE.WORKSTATION });

  if (workstations.length < 2) {
    return [];
  }

  return workstations.map(({ id }) => ({
    kind: 'poisson',
    id,
    sourceId: id,
    rate: DEFAULT_MESSAGE_RATE,
    destination: { kind: 'uniform' },
    size: {
      kind: 'constant',
      size: DEFAULT_MESSAGE_SIZE,
    },
  }));
};
