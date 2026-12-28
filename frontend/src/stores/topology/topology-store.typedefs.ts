import type { Topology } from '@netsim/core/network/Topology';
import type { Vector } from '@netsim/frontend/lib/vector';

export interface Layout {
  topology: Topology;
  positions: Map<number, Vector>;
  disabledNodes: Set<number>;
  disabledLinks: Set<number>;
  seed: number;
}
