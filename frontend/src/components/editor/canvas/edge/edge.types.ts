import type { Link } from '@netsim/core/network/Link';

export interface FrameOnTheLine {
  id: string;
  sourceId: string;
  progress: number; // 0 to 1
  isCorrupted: boolean;
}

// eslint-disable-next-line @typescript-eslint/consistent-type-definitions
export type EdgeData = {
  link: Link;
  frames: FrameOnTheLine[];
  bufferSizes: Record<string, number>;
  bufferCapacities: Record<string, number>;
};
