import type { Layer } from '@netsim/core/protocol/Layer';
import type { RelativeSimulationEvent } from '@netsim/core/simulation/events/SimulationEvent';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';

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
  readonly host: StatefulNode;

  // TODO: think up a more reliable link check. Assigning above/below does not reliably check that two layers fit:
  // the handlers are methods, so they are bivariant and X.25 over Ethernet II passes without the length X.25 needs,
  // while TypeScript's own variance for the boundaries rejects IPv4 over LAPB but accepts IPv4 over Ethernet II,
  // whose boundaries have the same shape
  above: Protocol<Service, UpperBoundary> | null;
  below: Protocol<LowerBoundary, Service> | null;

  onStart?(): RelativeSimulationEvent[];

  onRequest?(request: UpperBoundary['request']): RelativeSimulationEvent[];
  onIndication?(indication: LowerBoundary['indication']): RelativeSimulationEvent[];
  onResponse?(response: UpperBoundary['response']): RelativeSimulationEvent[];
  onConfirm?(confirm: LowerBoundary['confirm']): RelativeSimulationEvent[];

  onTimer?(timerId: number): RelativeSimulationEvent[];
}
