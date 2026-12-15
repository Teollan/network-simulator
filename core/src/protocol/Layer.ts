export const LAYER = {
  TRANSPORT: 'transport',
  NETWORK: 'network',
  DATA_LINK: 'data_link',
  PHYSICAL: 'physical',
} as const;

export type Layer = typeof LAYER[keyof typeof LAYER];
