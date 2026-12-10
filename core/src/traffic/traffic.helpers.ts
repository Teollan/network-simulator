import type { DataLinkData } from '@netsim/core/protocol/data-link/DataLinkData';

export function countBits(frame: DataLinkData) {
  return frame.length * 8;
}
