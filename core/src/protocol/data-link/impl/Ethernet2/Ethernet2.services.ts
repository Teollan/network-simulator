import type { Ethernet2Frame } from '@netsim/core/protocol/data-link/impl/Ethernet2/Ethernet2.frame';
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

export interface Ethernet2LowerBoundary {
  request: Operation<Ethernet2Frame, {
    next: StatefulNode;
    length: number; // bytes
  }>;
  indication: Operation<Ethernet2Frame, {
    previous: StatefulNode;
    length: number; // bytes
    corrupted: boolean;
  }>;
  response: never;
  confirm: Operation<Ethernet2Frame, {
    next: StatefulNode;
  }>;
}
