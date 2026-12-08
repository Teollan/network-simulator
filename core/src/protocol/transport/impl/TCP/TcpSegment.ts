import type { ApplicationData } from '@netsim/core/protocol/application/ApplicationData';
import { TRANSPORT_PROTOCOL } from '@netsim/core/protocol/transport/TransportData';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';

export const TCP_HEADER_LENGTH = 20; // bytes, without options

export interface TcpSegment {
  // Ephemeral fields: real TCP does not include these fields
  // either deriving them or not needing them at all.
  // They are mostly for convenience and are not counted for header length
  protocol: typeof TRANSPORT_PROTOCOL.TCP;
  // derived from IP's Total Length (like the checksum pseudo-header does)
  length: number; // bytes

  // Real fields
  source: StatefulNode;
  destination: StatefulNode;
  sequence: number;
  acknowledgement: number;
  flags: {
    syn: boolean,
    ack: boolean,
    fin: boolean,
  }
  // the payload: the application's slice of its message,
  // with its own framing (which message, whether it is the last slice) inside
  data?: ApplicationData;
}

export const SEGMENT_KIND = {
  SYN: 'syn',
  SYN_ACK: 'syn-ack',
  ACK: 'ack',
  DATA: 'data',
} as const;

export type SegmentKind = typeof SEGMENT_KIND[keyof typeof SEGMENT_KIND];

export function classifySegment({ flags }: TcpSegment): SegmentKind {
  if (flags.syn) {
    return flags.ack ? SEGMENT_KIND.SYN_ACK : SEGMENT_KIND.SYN;
  }

  return flags.ack ? SEGMENT_KIND.ACK : SEGMENT_KIND.DATA;
}

interface ControlFlags {
  syn?: boolean;
  ack?: boolean;
}

function makeControl(
  source: StatefulNode,
  destination: StatefulNode,
  { syn = false, ack = false }: ControlFlags,
): TcpSegment {
  return {
    protocol: TRANSPORT_PROTOCOL.TCP,
    length: TCP_HEADER_LENGTH,
    source,
    destination,
    sequence: 0,
    acknowledgement: 0,
    flags: {
      syn,
      ack,
      fin: false,
    },
  };
}

export const makeSyn = (source: StatefulNode, destination: StatefulNode) => (
  makeControl(source, destination, { syn: true })
);

export const makeSynAck = (source: StatefulNode, destination: StatefulNode) => (
  makeControl(source, destination, {
    syn: true,
    ack: true,
  })
);

export const makeAck = (
  source: StatefulNode,
  destination: StatefulNode,
  acknowledgement = 0,
): TcpSegment => ({
  ...makeControl(source, destination, { ack: true }),
  acknowledgement,
});

export const makeData = (
  source: StatefulNode,
  destination: StatefulNode,
  sequence: number,
  data: ApplicationData,
): TcpSegment => ({
  ...makeControl(source, destination, {}),
  length: TCP_HEADER_LENGTH + data.length,
  sequence,
  data,
});

export const getSegmentEnd = (segment: TcpSegment) => segment.sequence + (segment.data?.length ?? 0);
