import type { IPv4Packet } from '@netsim/core/protocol/network/impl/IPv4/IPv4.packet';
import type { Operation } from '@netsim/core/protocol/Protocol';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';

export interface IPv4UpperBoundary {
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

export interface IPv4LowerBoundary {
  request: Operation<IPv4Packet, {
    next: StatefulNode;
    length: number; // bytes
  }>;
  indication: Operation<IPv4Packet, {
    previous: StatefulNode;
  }>;
  response: never;
  confirm: never;
}
