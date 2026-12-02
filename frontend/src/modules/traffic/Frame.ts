import type { NetworkData } from '@/modules/protocol/network/NetworkData';
import type { StatefulNode } from '@/modules/simulation/state/StatefulNode';

export interface Frame {
  data: NetworkData;
  source: StatefulNode;
  destination: StatefulNode;
  isCorrupted: boolean;
}
