import type { Link } from '@netsim/core/network/Link';

export interface EdgePacket {
  id: string;
  sourceId: string;
  progress: number; // 0 to 1
  isCorrupted: boolean;
}

// eslint-disable-next-line @typescript-eslint/consistent-type-definitions
export type FloatingEdgeData = {
  model: Link;
  packets: EdgePacket[];
};
