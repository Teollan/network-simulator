import type { Frame } from '@netsim/core/traffic/Frame';

export function countBits(frame: Frame) {
  return frame.data.length * 8; // TODO: + FRAME_HEADER_LENGTH;
}
