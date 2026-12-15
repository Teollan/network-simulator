export const TRANSPORT_PROTOCOL = {
  TCP: 'transport::tcp',
  UDP: 'transport::udp',
} as const;

export type TransportProtocolKind = typeof TRANSPORT_PROTOCOL[keyof typeof TRANSPORT_PROTOCOL];

export const TRANSPORT_PROTOCOL_LABEL: Record<TransportProtocolKind, string> = {
  [TRANSPORT_PROTOCOL.TCP]: 'TCP (reliable, connection)',
  [TRANSPORT_PROTOCOL.UDP]: 'UDP (datagram)',
};
