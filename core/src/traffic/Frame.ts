import type { NetworkData } from '@netsim/core/protocol/network/NetworkData';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';

export interface Frame {
  data: NetworkData;
  source: StatefulNode;
  destination: StatefulNode;
  isCorrupted: boolean;
}
