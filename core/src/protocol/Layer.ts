export const LAYER = {
  TRANSPORT: 'transport',
  NETWORK: 'network',
  DATA_LINK: 'data_link',
} as const;

export type Layer = typeof LAYER[keyof typeof LAYER];
