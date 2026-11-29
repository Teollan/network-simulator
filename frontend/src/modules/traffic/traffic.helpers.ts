import type { Frame } from '@/modules/traffic/Frame';

export function countBits(frame: Frame) {
  return frame.packet.length * 8; // TODO: + FRAME_HEADER_LENGTH;
}
