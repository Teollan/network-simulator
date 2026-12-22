import type { Vector } from '@netsim/frontend/lib/vector';
import { create } from 'zustand';

export const INTERACTION = {
  EDIT_NODE: 'node::edit',
  DELETE_NODE: 'node::delete',
  CONNECT_NODE: 'node::connect',
  EDIT_LINK: 'link::edit',
  DELETE_LINK: 'link::delete',
} as const;

export type InteractionKind = typeof INTERACTION[keyof typeof INTERACTION];

export type Interaction = {
  kind: typeof INTERACTION.EDIT_NODE;
  nodeId: number;
} | {
  kind: typeof INTERACTION.DELETE_NODE;
  nodeId: number;
} | {
  kind: typeof INTERACTION.CONNECT_NODE;
  nodeId: number;
} | {
  kind: typeof INTERACTION.EDIT_LINK;
  linkId: number;
} | {
  kind: typeof INTERACTION.DELETE_LINK;
  linkId: number;
};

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

  setTarget: (target: Target) => void;
  resetTarget: () => void;

  startInteraction: (interaction: Interaction) => void;
  endInteraction: () => void;
}

export const useCanvasStore = create<CanvasStore>()((set) => ({
  target: null,
  interaction: null,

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
}));

export const useInteraction = <T extends InteractionKind>(kind: T) => (
  useCanvasStore(({ interaction }) => (
    interaction?.kind === kind
      ? interaction as Extract<Interaction, { kind: T }>
      : null
  ))
);
