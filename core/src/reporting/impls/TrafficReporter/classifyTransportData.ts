import {
  classifySegment,
  SEGMENT_KIND,
} from '@netsim/core/protocol/transport/impl/TCP/TcpSegment';
import {
  TRANSPORT_PROTOCOL,
  type TransportData,
} from '@netsim/core/protocol/transport/TransportData';

export const TRAFFIC_CLASS = {
  DATA: 'data',
  CONTROL: 'control',
} as const;

export type TrafficClass = typeof TRAFFIC_CLASS[keyof typeof TRAFFIC_CLASS];

export function classifyTransportData(data: TransportData): TrafficClass {
  switch (data.protocol) {
    case TRANSPORT_PROTOCOL.UDP:
      return TRAFFIC_CLASS.DATA;
    case TRANSPORT_PROTOCOL.TCP:
      return classifySegment(data) === SEGMENT_KIND.DATA ? TRAFFIC_CLASS.DATA : TRAFFIC_CLASS.CONTROL;
  }
}

export function getPayloadLength(data: TransportData): number {
  return data.data?.length ?? 0;
}
