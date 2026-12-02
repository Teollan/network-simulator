import type { StatefulNetwork } from '@/modules/simulation/state/StatefulNetwork';
import type { StatefulNode } from '@/modules/simulation/state/StatefulNode';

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
