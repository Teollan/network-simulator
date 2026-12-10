import type { NetworkData } from '@netsim/core/protocol/network/NetworkData';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';

export interface Ethernet2Frame {
  // Real fields
  source: StatefulNode;
  destination: StatefulNode;
  data: NetworkData;

  // Ephemeral fields
  length: number; // bytes: header + payload + FCS
  isCorrupted: boolean; // stands in for a failed FCS check
}
