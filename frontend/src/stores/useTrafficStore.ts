import { create } from 'zustand';
import type { Topology } from '@netsim/core/network/Topology';
import { NODE_TYPE } from '@netsim/core/network/node/Node.constants';
import type { TrafficGeneratorConfig } from '@netsim/core/traffic/generator/generator.typedefs';
import { makeDefaultTraffic } from '@netsim/core/traffic/makeDefaultTraffic';
import { Serial } from '@netsim/core/util/Serial';
import { pick } from '@netsim/core/util/functional';

export interface TrafficGeneratorEntry {
  id: number;
  config: TrafficGeneratorConfig;
}

interface TrafficStore {
  generators: TrafficGeneratorEntry[];
  isDefault: boolean;

  addGenerator: (config: TrafficGeneratorConfig) => void;
  updateGenerator: (id: number, config: TrafficGeneratorConfig) => void;
  removeGenerator: (id: number) => void;
  resetGenerators: (network: Topology) => void;
  syncGenerators: (network: Topology) => void;
}

const entriesSerial = new Serial();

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
    generators: [
      ...generators,
      {
        id: entriesSerial.next(),
        config,
      },
    ],
    isDefault: false,
  })),

  updateGenerator: (id, config) => set(({ generators }) => ({
    generators: generators.map((entry) => (
      entry.id === id
        ? {
          id,
          config,
        }
        : entry
    )),
    isDefault: false,
  })),

  removeGenerator: (id) => set(({ generators }) => ({
    generators: generators.filter((entry) => entry.id !== id),
    isDefault: false,
  })),

  resetGenerators: (network) => set({
    generators: makeDefaultTraffic(network).map((config) => ({
      id: entriesSerial.next(),
      config,
    })),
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
      generators: generators.filter(({ config }) => (
        referencedNodeIds(config).every((id) => workstationIds.has(id))
      )),
    });
  },
}));
