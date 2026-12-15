import { SEGMENT_KIND } from '@netsim/core/protocol/transport/impl/TCP/TCP.constants';
import { classifySegment } from '@netsim/core/protocol/transport/impl/TCP/TCP.helpers';
import type { TcpSegment } from '@netsim/core/protocol/transport/impl/TCP/TCP.segment';
import { TRANSPORT_PROTOCOL } from '@netsim/core/protocol/transport/TransportData';

export const TRAFFIC_CLASS = {
  DATA: 'data',
  CONTROL: 'control',
  LINK: 'link',
} as const;

export type TrafficClass = typeof TRAFFIC_CLASS[keyof typeof TRAFFIC_CLASS];

export function classifyTransportData(transport: string, data: unknown): TrafficClass {
  if (transport === TRANSPORT_PROTOCOL.TCP) {
    return classifySegment(data as TcpSegment) === SEGMENT_KIND.DATA ? TRAFFIC_CLASS.DATA : TRAFFIC_CLASS.CONTROL;
  }

  return TRAFFIC_CLASS.DATA;
}

export function getPayloadLength(data: unknown): number {
  return (data as { data?: { length: number } }).data?.length ?? 0;
}
