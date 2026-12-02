import type { Frame } from '@/modules/traffic/Frame';
import type { StatefulNode } from '@/modules/simulation/state/StatefulNode';
import type { TrafficGenerator } from '@/modules/traffic/generator/TrafficGenerator';
import type {
  ApplicationData,
  ApplicationMessage,
} from '@/modules/protocol/application/ApplicationData';
import type {
  TransportData,
  TransportProtocolKind,
} from '@/modules/protocol/transport/TransportData';
import type { NetworkData } from '@/modules/protocol/network/NetworkData';

export const SIMULATION_EVENT = {
  APPLICATION_SEND: 'application::send',
  APPLICATION_RECEIVE: 'application::receive',

  TRANSPORT_SEND: 'transport::send',
  TRANSPORT_RECEIVE: 'transport::receive',
  TRANSPORT_TIMEOUT: 'transport::timeout',

  NETWORK_SEND: 'network::send',
  NETWORK_ROUTE: 'network::route',
  NETWORK_DROP: 'network::drop',
  NETWORK_RECEIVE: 'network::receive',

  DATA_LINK_FORWARD: 'data_link::forward',
  DATA_LINK_PUMP: 'data_link::pump',
  DATA_LINK_RECEIVE: 'data_link::receive',

  PHYSICAL_TX_START: 'physical::tx_start',
  PHYSICAL_TX_END: 'physical::tx_end',
  PHYSICAL_RX_START: 'physical::rx_start',
  PHYSICAL_RX_END: 'physical::rx_end',
  PHYSICAL_CORRUPTION: 'physical::corruption',
} as const;

export type SimulationEventKind = typeof SIMULATION_EVENT[keyof typeof SIMULATION_EVENT];

export const PACKET_DROP_REASON = {
  HOP_LIMIT: 'hop-limit',
  NO_ROUTE: 'no-route',
  BUFFER_OVERFLOW: 'buffer-overflow',
  CORRUPTED: 'corrupted',
} as const;

export type PacketDropReason = typeof PACKET_DROP_REASON[keyof typeof PACKET_DROP_REASON];

export type SimulationEventData<K extends SimulationEventKind> = {
  [SIMULATION_EVENT.APPLICATION_SEND]: {
    message: ApplicationMessage;
    generator?: TrafficGenerator;
  };
  [SIMULATION_EVENT.APPLICATION_RECEIVE]: {
    thisNode: StatefulNode;
    message: ApplicationData;
  };

  [SIMULATION_EVENT.TRANSPORT_SEND]: {
    source: StatefulNode,
    destination: StatefulNode,
    protocol: TransportProtocolKind;
    data: ApplicationData;
  };
  [SIMULATION_EVENT.TRANSPORT_RECEIVE]: {
    host: StatefulNode,
    data: TransportData;
  };
  [SIMULATION_EVENT.TRANSPORT_TIMEOUT]: {
    host: StatefulNode,
    timerId: number;
  }

  [SIMULATION_EVENT.NETWORK_SEND]: {
    host: StatefulNode;
    data: TransportData;
  };
  [SIMULATION_EVENT.NETWORK_ROUTE]: {
    host: StatefulNode;
    previous: StatefulNode | null;
    data: NetworkData;
  }
  [SIMULATION_EVENT.NETWORK_DROP]: {
    data: NetworkData;
    host: StatefulNode;
    reason: PacketDropReason;
  };
  [SIMULATION_EVENT.NETWORK_RECEIVE]: {
    previous: StatefulNode | null;
    host: StatefulNode;
    data: NetworkData;
  };

  [SIMULATION_EVENT.DATA_LINK_FORWARD]: {
    frame: Frame;
  };
  [SIMULATION_EVENT.DATA_LINK_PUMP]: {
    source: StatefulNode;
    destination: StatefulNode;
    listenBeforeTalk: boolean;
  };
  [SIMULATION_EVENT.DATA_LINK_RECEIVE]: {
    frame: Frame;
  };

  [SIMULATION_EVENT.PHYSICAL_TX_START]: {
    frame: Frame;
  };
  [SIMULATION_EVENT.PHYSICAL_TX_END]: {
    frame: Frame;
  };
  [SIMULATION_EVENT.PHYSICAL_RX_START]: {
    frame: Frame;
  };
  [SIMULATION_EVENT.PHYSICAL_RX_END]: {
    frame: Frame;
  };
  [SIMULATION_EVENT.PHYSICAL_CORRUPTION]: {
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
  a.time - b.time || a.serial - b.serial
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
