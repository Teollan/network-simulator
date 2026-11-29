import type { Frame } from '@/modules/traffic/Frame';
import type { Message } from '@/modules/traffic/Message';
import type { Packet } from '@/modules/traffic/Packet';
import type { StatefulNode } from '@/modules/simulation/state/StatefulNode';
import type { TrafficGenerator } from '@/modules/traffic/generator/TrafficGenerator';

export const SIMULATION_EVENT_KIND = {
  MESSAGE_SENT: 'message::sent',
  MESSAGE_RECEIVED: 'message::received',

  PACKET_SENT: 'packet::sent',
  PACKET_RECEIVED: 'packet::received',
  PACKET_DROPPED: 'packet::dropped',

  DATA_LINK_FORWARD: 'data_link::forward',
  DATA_LINK_PUMP: 'data_link::pump',
  DATA_LINK_RECEIVE: 'data_link::receive',

  PHYSICAL_TX_START: 'physical::tx_start',
  PHYSICAL_TX_END: 'physical::tx_end',
  PHYSICAL_RX_START: 'physical::rx_start',
  PHYSICAL_RX_END: 'physical::rx_end',
  PHYSICAL_CORRUPTION: 'physical::corruption',
} as const;

export type SimulationEventKind = typeof SIMULATION_EVENT_KIND[keyof typeof SIMULATION_EVENT_KIND];

export const PACKET_DROP_REASON = {
  HOP_LIMIT: 'hop-limit',
  NO_ROUTE: 'no-route',
  BUFFER_OVERFLOW: 'buffer-overflow',
  CORRUPTED: 'corrupted',
} as const;

export type PacketDropReason = typeof PACKET_DROP_REASON[keyof typeof PACKET_DROP_REASON];

export type SimulationEventData<K extends SimulationEventKind> = {
  [SIMULATION_EVENT_KIND.MESSAGE_SENT]: {
    source: StatefulNode;
    destination: StatefulNode;
    message: Message;
    generator?: TrafficGenerator;
  };
  [SIMULATION_EVENT_KIND.MESSAGE_RECEIVED]: {
    thisNode: StatefulNode;
    message: Message;
  };

  [SIMULATION_EVENT_KIND.PACKET_SENT]: {
    from: StatefulNode | null;
    thisNode: StatefulNode;
    packet: Packet;
  };
  [SIMULATION_EVENT_KIND.PACKET_DROPPED]: {
    packet: Packet;
    thisNode: StatefulNode;
    reason: PacketDropReason;
  };
  [SIMULATION_EVENT_KIND.PACKET_RECEIVED]: {
    from: StatefulNode | null;
    thisNode: StatefulNode;
    packet: Packet;
  };

  [SIMULATION_EVENT_KIND.DATA_LINK_FORWARD]: {
    frame: Frame;
  };
  [SIMULATION_EVENT_KIND.DATA_LINK_PUMP]: {
    source: StatefulNode;
    destination: StatefulNode;
    listenBeforeTalk: boolean;
  };
  [SIMULATION_EVENT_KIND.DATA_LINK_RECEIVE]: {
    frame: Frame;
  };

  [SIMULATION_EVENT_KIND.PHYSICAL_TX_START]: {
    frame: Frame;
  };
  [SIMULATION_EVENT_KIND.PHYSICAL_TX_END]: {
    frame: Frame;
  };
  [SIMULATION_EVENT_KIND.PHYSICAL_RX_START]: {
    frame: Frame;
  };
  [SIMULATION_EVENT_KIND.PHYSICAL_RX_END]: {
    frame: Frame;
  };
  [SIMULATION_EVENT_KIND.PHYSICAL_CORRUPTION]: {
    frame: Frame;
  };
}[K];

export type SimulationEvent<K extends SimulationEventKind = SimulationEventKind> = {
  [P in K]: {
    kind: P;
    data: SimulationEventData<P>;
    time: number;
    serial: number;
  };
}[K];

export type RelativeSimulationEvent<K extends SimulationEventKind = SimulationEventKind> = {
  [P in K]: {
    kind: P;
    data: SimulationEventData<P>;
    eta: number;
  };
}[K];

export const byTimeAndSerial = (a: SimulationEvent, b: SimulationEvent) => (
  a.time < b.time || (a.time === b.time && a.serial < b.serial)
);

export const isEventOfKind = <K extends SimulationEventKind>(...kinds: K[]) => {
  return (event: SimulationEvent): event is Extract<SimulationEvent, { kind: K }> => (
    kinds.some((kind) => kind === event.kind)
  );
};

export const hasEventHappenedBy = (time: number) => {
  return (event: SimulationEvent) => (
    event.time <= time
  );
};
