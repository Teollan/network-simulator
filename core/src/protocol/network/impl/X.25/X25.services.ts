import type { X25Packet } from '@netsim/core/protocol/network/impl/X.25/X25.packet';
import type { Operation } from '@netsim/core/protocol/Protocol';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';

export interface X25UpperBoundary {
  request: Operation<unknown, {
    source: StatefulNode;
    destination: StatefulNode;
    length: number; // bytes
  }>;
  indication: Operation<unknown, {
    previous: StatefulNode;
  }>;
  response: never;
  confirm: never;
}

export interface X25LowerBoundary {
  request: Operation<X25Packet, {
    next: StatefulNode;
    length: number; // bytes
  }>;
  indication: Operation<X25Packet, {
    previous: StatefulNode;
    length: number;
  }>;
  response: never;
  confirm: never;
}
