import type { TcpSegment } from '@/modules/protocol/transport/impl/TCP/TCP';
import type { UdpDatagram } from '@/modules/protocol/transport/impl/UDP/UDP';

export type TransportData = UdpDatagram | TcpSegment;

export const TRANSPORT_PROTOCOL = {
  TCP: 'transport::tcp',
  UDP: 'transport::udp',
} as const;

export type TransportProtocolKind = typeof TRANSPORT_PROTOCOL[keyof typeof TRANSPORT_PROTOCOL];
