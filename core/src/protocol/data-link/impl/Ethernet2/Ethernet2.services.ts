import type { Operation } from '@netsim/core/protocol/Protocol';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';

export interface Ethernet2UpperBoundary {
  request: Operation<unknown, {
    next: StatefulNode;
    length: number; // bytes
  }>;
  indication: Operation<unknown, {
    previous: StatefulNode;
  }>;
  response: never;
  confirm: never;
}
