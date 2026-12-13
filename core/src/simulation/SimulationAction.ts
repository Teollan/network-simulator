import type { Boundary } from '@netsim/core/protocol/Protocol';
import type { PacketDropReason } from '@netsim/core/simulation/events/SimulationEvent';

export const SIMULATION_ACTION = {
  DOWN: 'sim::down',
  UP: 'sim::up',
  TIMER_START: 'sim::timer_start',
  TIMER_CANCEL: 'sim::timer_cancel',
  TIMER_FIRED: 'sim::timer_fired',
  DROP: 'sim::drop',
} as const;

export type SimulationActionKind = typeof SIMULATION_ACTION[keyof typeof SIMULATION_ACTION];

export type Down<B extends Boundary> = { kind: typeof SIMULATION_ACTION.DOWN } & B['down'];
export type Up<B extends Boundary> = { kind: typeof SIMULATION_ACTION.UP } & B['up'];

export interface TimerStart {
  kind: typeof SIMULATION_ACTION.TIMER_START;
  data: { timerId: number };
  context: { time: number }; // ms
}

export interface TimerCancel {
  kind: typeof SIMULATION_ACTION.TIMER_CANCEL;
  data: { timerId: number };
}

export interface TimerFired {
  kind: typeof SIMULATION_ACTION.TIMER_FIRED;
  data: { timerId: number };
}

export interface Drop<Data> {
  kind: typeof SIMULATION_ACTION.DROP;
  data: Data;
  context: { reason: PacketDropReason };
}
