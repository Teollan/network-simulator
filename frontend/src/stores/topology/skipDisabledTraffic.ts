import { NODE_TYPE } from '@netsim/core/network/node/Node.constants';
import type { TrafficGeneratorConfig } from '@netsim/core/traffic/generator/generator.typedefs';
import type { Layout } from '@netsim/frontend/stores/topology/topology-store.typedefs';

export const skipDisabledTraffic = (
  generators: TrafficGeneratorConfig[],
  { topology, disabledNodes }: Layout,
): TrafficGeneratorConfig[] => {
  const enabledWorkstations = topology
    .getNodes({ type: NODE_TYPE.WORKSTATION })
    .filter(({ id }) => !disabledNodes.has(id));

  return generators
    .map((config) => (
      config.kind === 'scripted'
        ? {
          ...config,
          transmissions: config.transmissions.filter(({ destinationId }) => !disabledNodes.has(destinationId)),
        }
        : config
    ))
    .filter((config) => {
      if (config.kind === 'scripted') {
        return config.transmissions.length > 0;
      }

      const { sourceId, destination } = config;

      return destination.kind === 'constant'
        ? !disabledNodes.has(destination.destinationId)
        : enabledWorkstations.some(({ id }) => id !== sourceId);
    });
};
