import type { Vector } from '@netsim/frontend/lib/vector';
import { create } from 'zustand';

export const INTERACTION = {
  CONNECT_NODE: 'node::connect',
} as const;

export type InteractionKind = typeof INTERACTION[keyof typeof INTERACTION];

export interface Interaction {
  kind: typeof INTERACTION.CONNECT_NODE;
  nodeId: number;
}

export type Target = {
  kind: 'pane';
  position: Vector;
} | {
  kind: 'node';
  nodeId: number;
} | {
  kind: 'link';
  linkId: number;
};

interface CanvasStore {
  target: Target | null;
  interaction: Interaction | null;

  shouldShowBuffers: boolean;
  shouldShowWeights: boolean;

  setTarget: (target: Target) => void;
  resetTarget: () => void;

  startInteraction: (interaction: Interaction) => void;
  endInteraction: () => void;

  setShowBuffers: (value: boolean) => void;
  setShowWeights: (value: boolean) => void;
}

export const useCanvasStore = create<CanvasStore>()((set) => ({
  target: null,
  interaction: null,

  shouldShowBuffers: false,
  shouldShowWeights: true,

  setTarget(target: Target) {
    set({ target });
  },

  resetTarget() {
    set({ target: null });
  },

  startInteraction(interaction: Interaction) {
    set({ interaction });
  },

  endInteraction() {
    set({ interaction: null });
  },

  setShowBuffers(value: boolean) {
    set({ shouldShowBuffers: value });
  },

  setShowWeights(value: boolean) {
    set({ shouldShowWeights: value });
  },
}));

export const useInteraction = <T extends InteractionKind>(kind: T) => (
  useCanvasStore(({ interaction }) => (
    interaction?.kind === kind
      ? interaction as Extract<Interaction, { kind: T }>
      : null
  ))
);
