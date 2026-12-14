import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';

export interface IPv4Packet<Data = unknown> {
  source: StatefulNode,
  destination: StatefulNode,
  id: number;
  ttl: number; // hops
  length: number; // bytes
  protocol: string; // the id of the protocol the data belongs to
  data: Data;
}
