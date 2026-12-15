export const TRANSPORT_PROTOCOL = {
  TCP: 'transport::tcp',
  UDP: 'transport::udp',
} as const;

export type TransportProtocolKind = typeof TRANSPORT_PROTOCOL[keyof typeof TRANSPORT_PROTOCOL];
