import type { StatefulNetwork } from '@netsim/core/simulation/state/StatefulNetwork';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';

export interface RoutingOptions {
  topology: StatefulNetwork,
  host: StatefulNode;
  table: RoutingTable;
  previous: StatefulNode | null;
  destination: StatefulNode;
  exclude?: StatefulNode[];
}

export type RoutingTable = ReadonlyMap<StatefulNode, ReadonlyMap<StatefulNode, number>>;

export interface RoutingPolicy {
  computeTables?(network: StatefulNetwork): Map<StatefulNode, RoutingTable>; // loaded before the run
  route(options: RoutingOptions): StatefulNode[];
}
