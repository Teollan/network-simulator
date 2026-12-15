import type { LapbFrame } from '@netsim/core/protocol/data-link/impl/LAPB/LAPB.frame';
import type { Operation } from '@netsim/core/protocol/Protocol';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';

export interface LapbUpperBoundary {
  request: Operation<unknown, {
    next: StatefulNode;
    length: number; // bytes
  }>;
  indication: Operation<unknown, {
    previous: StatefulNode;
    length: number; // bytes
  }>;
  response: never;
  confirm: never;
}

export interface LapbLowerBoundary {
  request: Operation<LapbFrame, {
    next: StatefulNode;
    length: number; // bytes
  }>;
  indication: Operation<LapbFrame, {
    previous: StatefulNode;
    length: number; // bytes
    corrupted: boolean;
  }>;
  response: never;
  confirm: Operation<LapbFrame, {
    next: StatefulNode;
  }>;
}
