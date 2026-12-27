import type { Transmission } from '@netsim/core/protocol/physical/impl/SimulationPhysicalProtocol/SimulationPhysicalProtocol.transmission';
import type {
  BufferChangeEventData,
  ConfirmEventData,
  DropEventData,
  IndicationEventData,
  RequestEventData,
  ResponseEventData,
  RoutingTableUpdateEventData,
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
  BUFFER_CHANGE: 'sim::buffer_change',
  ROUTING_TABLE_UPDATE: 'sim::routing_table_update',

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
  LOOP: 'loop',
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
  [SIMULATION_EVENT.BUFFER_CHANGE]: BufferChangeEventData;
  [SIMULATION_EVENT.ROUTING_TABLE_UPDATE]: RoutingTableUpdateEventData;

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
