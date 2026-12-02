import type { StatefulNetwork } from '@km/core/simulation/state/StatefulNetwork';
import type { StatefulNode } from '@km/core/simulation/state/StatefulNode';

export interface RoutingOptions {
  topology: StatefulNetwork,
  host: StatefulNode;
  previous: StatefulNode | null;
  destination: StatefulNode;
}

export interface RoutingPolicy {
  init?(topology: StatefulNetwork): void;
  route(options: RoutingOptions): StatefulNode[];
}
