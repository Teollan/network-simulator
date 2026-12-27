import type {
  Operation,
  Protocol,
  Service,
} from '@netsim/core/protocol/Protocol';
import type { RoutingTable } from '@netsim/core/routing/RoutingPolicy';
import {
  type PacketDropReason,
  SIMULATION_EVENT,
  type RelativeSimulationEvent,
} from '@netsim/core/simulation/events/SimulationEvent';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';

// Should *NOT* be exported
declare const checked: unique symbol;

export interface RequestEventData {
  protocol: Protocol<Service, Service>;
  request: Operation;
  readonly [checked]: true;
}

export function makeRequestEvent<Upper extends Service>(
  protocol: Protocol<Upper, Service>,
  request: NoInfer<Upper['request']>,
  eta = 0,
): RelativeSimulationEvent<typeof SIMULATION_EVENT.REQUEST> {
  return {
    kind: SIMULATION_EVENT.REQUEST,
    data: {
      protocol,
      request,
    } as RequestEventData,
    eta,
  };
}

export interface IndicationEventData {
  protocol: Protocol<Service, Service>;
  indication: Operation;
  readonly [checked]: true;
}

export function makeIndicationEvent<Lower extends Service>(
  protocol: Protocol<Service, Lower>,
  indication: NoInfer<Lower['indication']>,
  eta = 0,
): RelativeSimulationEvent<typeof SIMULATION_EVENT.INDICATION> {
  return {
    kind: SIMULATION_EVENT.INDICATION,
    data: {
      protocol,
      indication,
    } as IndicationEventData,
    eta,
  };
}

export interface ResponseEventData {
  protocol: Protocol<Service, Service>;
  response: Operation;
  readonly [checked]: true;
}

export function makeResponseEvent<Upper extends Service>(
  protocol: Protocol<Upper, Service>,
  response: NoInfer<Upper['response']>,
  eta = 0,
): RelativeSimulationEvent<typeof SIMULATION_EVENT.RESPONSE> {
  return {
    kind: SIMULATION_EVENT.RESPONSE,
    data: {
      protocol,
      response,
    } as ResponseEventData,
    eta,
  };
}

export interface ConfirmEventData {
  protocol: Protocol<Service, Service>;
  confirm: Operation;
  readonly [checked]: true;
}

export function makeConfirmEvent<Lower extends Service>(
  protocol: Protocol<Service, Lower>,
  confirm: NoInfer<Lower['confirm']>,
  eta = 0,
): RelativeSimulationEvent<typeof SIMULATION_EVENT.CONFIRM> {
  return {
    kind: SIMULATION_EVENT.CONFIRM,
    data: {
      protocol,
      confirm,
    } as ConfirmEventData,
    eta,
  };
}

export interface TimerEventData {
  protocol: Protocol<Service, Service>;
  timerId: number;
}

export function makeTimerEvent(
  protocol: Protocol<Service, Service>,
  timerId: number,
  delay: number,
): RelativeSimulationEvent<typeof SIMULATION_EVENT.TIMER> {
  return {
    kind: SIMULATION_EVENT.TIMER,
    data: {
      protocol,
      timerId,
    },
    eta: delay,
  };
}

export function makeTimerCancelEvent(
  protocol: Protocol<Service, Service>,
  timerId: number,
): RelativeSimulationEvent<typeof SIMULATION_EVENT.TIMER_CANCEL> {
  return {
    kind: SIMULATION_EVENT.TIMER_CANCEL,
    data: {
      protocol,
      timerId,
    },
    eta: 0,
  };
}

export interface DropEventData {
  protocol: Protocol<Service, Service>;
  data: unknown;
  reason: PacketDropReason;
}

export function makeDropEvent(
  protocol: Protocol<Service, Service>,
  data: unknown,
  reason: PacketDropReason,
): RelativeSimulationEvent<typeof SIMULATION_EVENT.DROP> {
  return {
    kind: SIMULATION_EVENT.DROP,
    data: {
      protocol,
      data,
      reason,
    },
    eta: 0,
  };
}

export interface BufferChangeEventData {
  protocol: Protocol<Service, Service>;
  peer: StatefulNode;
  length: number;
}

export function makeBufferChangeEvent(
  protocol: Protocol<Service, Service>,
  peer: StatefulNode,
  length: number,
): RelativeSimulationEvent<typeof SIMULATION_EVENT.BUFFER_CHANGE> {
  return {
    kind: SIMULATION_EVENT.BUFFER_CHANGE,
    data: {
      protocol,
      peer,
      length,
    },
    eta: 0,
  };
}

export interface RoutingTableUpdateEventData {
  host: StatefulNode;
  table: RoutingTable;
}

export function makeRoutingTableUpdateEvent(
  host: StatefulNode,
  table: RoutingTable,
  eta = 0,
): RelativeSimulationEvent<typeof SIMULATION_EVENT.ROUTING_TABLE_UPDATE> {
  return {
    kind: SIMULATION_EVENT.ROUTING_TABLE_UPDATE,
    data: {
      host,
      table,
    },
    eta,
  };
}
