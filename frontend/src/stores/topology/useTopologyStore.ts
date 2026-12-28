import { create } from 'zustand';
import { toast } from 'sonner';
import { Topology } from '@netsim/core/network/Topology';
import { DEFAULT_TOPOLOGY_SPEC } from '@netsim/core/network/network.constants';
import {
  layoutNetwork,
} from '@netsim/frontend/modules/layout/layoutNetwork';
import { useTraceStore } from '@netsim/frontend/stores/useTraceStore';
import { useTrafficStore } from '@netsim/frontend/stores/useTrafficStore';
import { TopologyBuilder } from '@netsim/core/network/builder/TopologyBuilder';
import type {
  TopologyBuilderAction,
  TopologySpec,
} from '@netsim/core/network/builder/TopologySpec';
import { getRandomSeed } from '@netsim/core/random/getRandomSeed';
import type { Vector } from '@netsim/frontend/lib/vector';
import type {
  CreateLinkFields,
  UpdateLinkFields,
} from '@netsim/core/network/Link';
import type {
  CreateNodeFields,
  UpdateNodeFields,
} from '@netsim/core/network/node/Node.typedefs';
import type { Layout } from '@netsim/frontend/stores/topology/topology-store.typedefs';

interface TopologyStore {
  spec: TopologySpec;
  layout: Layout | null;
  isGenerating: boolean;

  setSpec: (spec: Partial<TopologySpec>) => void;
  addAction: (action: TopologyBuilderAction) => void;
  updateAction: (idx: number, action: TopologyBuilderAction) => void;
  removeAction: (idx: number) => void;
  moveAction: (idx: number, offset: number) => void;
  resetActions: () => void;
  generateTopology: () => Promise<void>;

  addNode: (node: CreateNodeFields, at: Vector) => void;
  editNode: (node: UpdateNodeFields) => void;
  deleteNode: (id: number) => void;
  setNodeEnable: (id: number, enabled: boolean) => void;

  addLink: (link: CreateLinkFields) => void;
  editLink: (link: UpdateLinkFields) => void;
  deleteLink: (id: number) => void;
  setLinkEnable: (id: number, enabled: boolean) => void;
}

export const useTopologyStore = create<TopologyStore>()((set, get) => ({
  spec: DEFAULT_TOPOLOGY_SPEC,
  layout: null,
  isGenerating: false,

  setSpec: (spec) => set((state) => ({
    spec: {
      ...state.spec,
      ...spec,
    },
  })),

  addAction: (action) => set(({ spec }) => ({
    spec: {
      ...spec,
      actions: [...spec.actions, action],
    },
  })),

  updateAction: (idx, action) => set(({ spec }) => ({
    spec: {
      ...spec,
      actions: spec.actions.with(idx, action),
    },
  })),

  removeAction: (idx) => set(({ spec }) => ({
    spec: {
      ...spec,
      actions: spec.actions.toSpliced(idx, 1),
    },
  })),

  moveAction: (idx, offset) => set(({ spec }) => {
    const target = idx + offset;

    if (target < 0 || target >= spec.actions.length) {
      return {};
    }

    const actions = [...spec.actions];

    [actions[idx], actions[target]] = [actions[target], actions[idx]];

    return {
      spec: {
        ...spec,
        actions,
      },
    };
  }),

  resetActions: () => set(({ spec }) => ({
    spec: {
      ...spec,
      actions: DEFAULT_TOPOLOGY_SPEC.actions,
    },
  })),

  generateTopology: async () => {
    const {
      isGenerating,
      spec,
    } = get();

    if (isGenerating) {
      return;
    }

    set({ isGenerating: true });

    try {
      const seed = spec.seed ?? getRandomSeed();
      const network = new TopologyBuilder(seed).build(spec);
      const positions = await layoutNetwork(network);

      set({
        layout: {
          topology: network,
          positions,
          disabledNodes: new Set(),
          disabledLinks: new Set(),
          seed,
        },
        isGenerating: false,
      });

      useTraceStore.getState().clearEvents();
      useTrafficStore.getState().syncGenerators(network);
    } catch (error) {
      console.error('Network generation failed', error);

      toast.error('Topology generation failed', {
        description: error instanceof Error ? error.message : String(error),
      });

      set({ isGenerating: false });
    }
  },

  addNode: (node, at) => {
    const { layout } = get();

    if (!layout) {
      const topology = new Topology();
      const created = topology.createNode(node);

      const positions = new Map([[created.id, at]]);

      set({
        layout: {
          topology,
          positions,
          disabledNodes: new Set(),
          disabledLinks: new Set(),
          seed: getRandomSeed(),
        },
      });

      useTrafficStore.getState().syncGenerators(topology);

      return;
    }

    const created = layout.topology.createNode(node);

    layout.positions.set(created.id, at);

    set({
      layout: { ...layout },
    });

    useTrafficStore.getState().syncGenerators(layout.topology);
  },

  editNode: (node) => {
    const { layout } = get();

    if (!layout) {
      throw new Error('Cannot edit node without a topology');
    }

    layout.topology.updateNode(node);

    set({
      layout: { ...layout },
    });

    useTrafficStore.getState().syncGenerators(layout.topology);
  },

  deleteNode: (id) => {
    const { layout } = get();

    if (!layout) {
      throw new Error('Cannot delete node without a topology');
    }

    layout.topology.deleteNode(id);
    layout.positions.delete(id);

    set({
      layout: { ...layout },
    });

    useTrafficStore.getState().syncGenerators(layout.topology);
  },

  setNodeEnable: (nodeId, enabled) => {
    const { layout } = get();

    if (!layout) {
      throw new Error('Cannot disable node without a topology');
    }

    if (enabled) {
      layout.disabledNodes.delete(nodeId);
    } else {
      layout.disabledNodes.add(nodeId);
    }

    set({
      layout: {
        ...layout,
        disabledNodes: new Set(layout.disabledNodes),
      },
    });
  },

  addLink: (link) => {
    const { layout } = get();

    if (!layout) {
      throw new Error('Cannot add link without a topology');
    }

    layout.topology.createLink(link);

    set({
      layout: { ...layout },
    });
  },

  editLink: (link) => {
    const { layout } = get();

    if (!layout) {
      throw new Error('Cannot edit link without a topology');
    }

    layout.topology.updateLink(link);

    set({
      layout: { ...layout },
    });
  },

  deleteLink: (id) => {
    const { layout } = get();

    if (!layout) {
      throw new Error('Cannot delete link without a topology');
    }

    layout.topology.deleteLink(id);

    set({
      layout: { ...layout },
    });
  },

  setLinkEnable: (id, enabled) => {
    const { layout } = get();

    if (!layout) {
      throw new Error('Cannot disable link without a topology');
    }

    if (enabled) {
      layout.disabledLinks.delete(id);
    } else {
      layout.disabledLinks.add(id);
    }

    set({
      layout: {
        ...layout,
        disabledLinks: new Set(layout.disabledLinks),
      },
    });
  },
}));
