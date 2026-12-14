import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';

export interface Ethernet2Frame<Data = unknown> {
  source: StatefulNode;
  destination: StatefulNode;
  data: Data;
}
