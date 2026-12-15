import type { Operation } from '@netsim/core/protocol/Protocol';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';

export interface SimulationPhysicalUpperBoundary<Frame = unknown> {
  request: Operation<Frame, {
    next: StatefulNode;
    length: number; // bytes
  }>;
  indication: Operation<Frame, {
    previous: StatefulNode;
    length: number; // bytes
    corrupted: boolean;
  }>;
  response: never;
  confirm: Operation<Frame, {
    next: StatefulNode;
  }>;
}

export interface SimulationPhysicalLowerBoundary<Frame = unknown> {
  request: never;
  indication: Operation<Frame, {
    previous: StatefulNode;
    length: number; // bytes
    corrupted: boolean;
  }>;
  response: never;
  confirm: Operation<Frame, {
    next: StatefulNode;
  }>;
}
