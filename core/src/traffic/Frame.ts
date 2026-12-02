import type { NetworkData } from '@km/core/protocol/network/NetworkData';
import type { StatefulNode } from '@km/core/simulation/state/StatefulNode';

export interface Frame {
  data: NetworkData;
  source: StatefulNode;
  destination: StatefulNode;
  isCorrupted: boolean;
}
