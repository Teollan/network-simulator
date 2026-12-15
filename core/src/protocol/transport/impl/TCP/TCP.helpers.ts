import type { ApplicationData } from '@netsim/core/protocol/application/impl/SimulationApplicationProtocol/SimulationApplicationProtocol.data';
import {
  SEGMENT_KIND,
  type SegmentKind,
} from '@netsim/core/protocol/transport/impl/TCP/TCP.constants';
import type { TcpSegment } from '@netsim/core/protocol/transport/impl/TCP/TCP.segment';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';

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

export const isSyn = (segment: TcpSegment) => {
  return segment.flags.syn;
};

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
  sequence,
  data,
});

export const getSegmentEnd = (segment: TcpSegment) => segment.sequence + (segment.data?.length ?? 0);
