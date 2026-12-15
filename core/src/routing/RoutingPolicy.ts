import type { StatefulNetwork } from '@netsim/core/simulation/state/StatefulNetwork';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';

export interface RoutingOptions {
  topology: StatefulNetwork,
  host: StatefulNode;
  previous: StatefulNode | null;
  destination: StatefulNode;
  exclude?: StatefulNode[];
}

export interface RoutingPolicy {
  init?(topology: StatefulNetwork): void;
  route(options: RoutingOptions): StatefulNode[];
}
