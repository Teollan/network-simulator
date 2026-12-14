export const TCP_HEADER_LENGTH = 20; // bytes, without options

export const SEGMENT_KIND = {
  SYN: 'syn',
  SYN_ACK: 'syn-ack',
  ACK: 'ack',
  DATA: 'data',
} as const;

export type SegmentKind = typeof SEGMENT_KIND[keyof typeof SEGMENT_KIND];
