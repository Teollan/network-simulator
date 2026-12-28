import { create } from 'zustand';
import type { Topology } from '@netsim/core/network/Topology';
import { NODE_TYPE } from '@netsim/core/network/node/Node.constants';
import type { TrafficGeneratorConfig } from '@netsim/core/traffic/generator/generator.typedefs';
import { makeDefaultTraffic } from '@netsim/core/traffic/makeDefaultTraffic';
import { pick } from '@netsim/core/util/functional';

interface TrafficStore {
  generators: TrafficGeneratorConfig[];
  isDefault: boolean;

  addGenerator: (config: TrafficGeneratorConfig) => void;
  updateGenerator: (config: TrafficGeneratorConfig) => void;
  removeGenerator: (id: number) => void;
  resetGenerators: (network: Topology) => void;
  syncGenerators: (network: Topology) => void;
}

const referencedNodeIds = (config: TrafficGeneratorConfig): number[] => {
  switch (config.kind) {
    case 'scripted':
      return [config.sourceId, ...config.transmissions.map(({ destinationId }) => destinationId)];
    default:
      return config.destination.kind === 'constant'
        ? [config.sourceId, config.destination.destinationId]
        : [config.sourceId];
  }
};

export const useTrafficStore = create<TrafficStore>()((set, get) => ({
  generators: [],
  isDefault: true,

  addGenerator: (config) => set(({ generators }) => ({
    generators: [...generators, config],
    isDefault: false,
  })),

  updateGenerator: (config) => set(({ generators }) => ({
    generators: generators.map((generator) => (
      generator.id === config.id ? config : generator
    )),
    isDefault: false,
  })),

  removeGenerator: (id) => set(({ generators }) => ({
    generators: generators.filter((generator) => generator.id !== id),
    isDefault: false,
  })),

  resetGenerators: (network) => set({
    generators: makeDefaultTraffic(network),
    isDefault: true,
  }),

  syncGenerators: (network) => {
    const { generators, isDefault, resetGenerators } = get();

    if (isDefault) {
      resetGenerators(network);

      return;
    }

    const workstationIds = new Set(
      network
        .getNodes({ type: NODE_TYPE.WORKSTATION })
        .map(pick('id')),
    );

    set({
      generators: generators.filter((config) => (
        referencedNodeIds(config).every((id) => workstationIds.has(id))
      )),
    });
  },
}));
