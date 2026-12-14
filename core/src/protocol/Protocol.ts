import type { Layer } from '@netsim/core/protocol/Layer';
import type { RelativeSimulationEvent } from '@netsim/core/simulation/events/SimulationEvent';

export interface Operation<Data = unknown, Context = unknown> {
  data: Data;
  context: Context;
};

export type DataOf<T extends Operation> = T extends Operation<infer Data, unknown> ? Data : never;
export type ContextOf<T extends Operation> = T extends Operation<unknown, infer Context> ? Context : never;

export interface Service {
  request: Operation;
  indication: Operation;
  response: Operation;
  confirm: Operation;
}

export interface Protocol<
  UpperBoundary extends Service,
  LowerBoundary extends Service,
> {
  readonly id: string;
  readonly layer: Layer;

  above: Protocol<Service, UpperBoundary> | null;
  below: Protocol<LowerBoundary, Service> | null;

  onRequest(request: UpperBoundary['request']): RelativeSimulationEvent[];
  onIndication(indication: LowerBoundary['indication']): RelativeSimulationEvent[];
  onResponse?(response: UpperBoundary['response']): RelativeSimulationEvent[];
  onConfirm?(confirm: LowerBoundary['confirm']): RelativeSimulationEvent[];

  onTimer?(timerId: number): RelativeSimulationEvent[];
}
