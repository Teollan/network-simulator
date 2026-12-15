import type { DataLinkData } from '@netsim/core/protocol/data-link/DataLinkData';
import type { Transmission } from '@netsim/core/protocol/physical/impl/SimulationPhysicalProtocol/SimulationPhysicalProtocol.transmission';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';
import type { TrafficGenerator } from '@netsim/core/traffic/generator/TrafficGenerator';
import type {
  ApplicationData,
  ApplicationMessage,
} from '@netsim/core/protocol/application/ApplicationData';
import type { TransportData } from '@netsim/core/protocol/transport/TransportData';
import type { NetworkData } from '@netsim/core/protocol/network/NetworkData';
import type {
  ConfirmEventData,
  DropEventData,
  IndicationEventData,
  RequestEventData,
  ResponseEventData,
  TimerEventData,
} from '@netsim/core/simulation/events/SimulationEvent.helpers';

export const SIMULATION_EVENT = {
  REQUEST: 'sim::request',
  INDICATION: 'sim::indication',
  RESPONSE: 'sim::response',
  CONFIRM: 'sim::confirm',
  TIMER: 'sim::timer',
  TIMER_CANCEL: 'sim::timer_cancel',
  DROP: 'sim::drop',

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
  DATA_LINK_TIMEOUT: 'data_link::timeout',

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
  [SIMULATION_EVENT.REQUEST]: RequestEventData;
  [SIMULATION_EVENT.INDICATION]: IndicationEventData;
  [SIMULATION_EVENT.RESPONSE]: ResponseEventData;
  [SIMULATION_EVENT.CONFIRM]: ConfirmEventData;
  [SIMULATION_EVENT.TIMER]: TimerEventData;
  [SIMULATION_EVENT.TIMER_CANCEL]: TimerEventData;
  [SIMULATION_EVENT.DROP]: DropEventData;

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
    host: StatefulNode;
    next: StatefulNode;
    data: NetworkData;
  };
  [SIMULATION_EVENT.DATA_LINK_PUMP]: {
    source: StatefulNode;
    destination: StatefulNode;
    listenBeforeTalk: boolean;
  };
  [SIMULATION_EVENT.DATA_LINK_RECEIVE]: {
    frame: DataLinkData;
  };
  [SIMULATION_EVENT.DATA_LINK_TIMEOUT]: {
    host: StatefulNode;
    timerId: number;
  };

  [SIMULATION_EVENT.PHYSICAL_TX_START]: {
    transmission: Transmission;
  };
  [SIMULATION_EVENT.PHYSICAL_TX_END]: {
    transmission: Transmission;
  };
  [SIMULATION_EVENT.PHYSICAL_RX_START]: {
    transmission: Transmission;
  };
  [SIMULATION_EVENT.PHYSICAL_RX_END]: {
    transmission: Transmission;
  };
  [SIMULATION_EVENT.PHYSICAL_CORRUPTION]: {
    transmission: Transmission;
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
