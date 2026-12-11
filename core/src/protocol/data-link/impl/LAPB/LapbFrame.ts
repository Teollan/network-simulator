import type { NetworkData } from '@netsim/core/protocol/network/NetworkData';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';

// Frame structure for basic (modulo 8) operation, ITU-T X.25 (10/96) §2.2.7, Table 2-1
export const LAPB_FLAG_LENGTH = 1; // bytes, 01111110 opening and closing every frame
export const LAPB_ADDRESS_LENGTH = 1; // bytes
export const LAPB_CONTROL_LENGTH = 1; // bytes, for modulo 8
export const LAPB_FCS_LENGTH = 2; // bytes, 16-bit FCS

// Both flags, address, control, information field, FCS.
// The 0 bits inserted for transparency (§2.2.2.1) are not counted
export function getLapbFrameLength(informationLength: number): number {
  return 2 * LAPB_FLAG_LENGTH + LAPB_ADDRESS_LENGTH + LAPB_CONTROL_LENGTH + informationLength + LAPB_FCS_LENGTH;
}

export const LAPB_MODULUS = 8;

// Single link addresses, §2.4.2: A = 11000000 and B = 10000000 in transmission order, bit 1 first and lowest.
// A command carries the address of the end it is sent to, a response the address of the end sending it;
// the DTE end is A, the DCE end is B
export const LAPB_ADDRESS = {
  A: 0x03,
  B: 0x01,
} as const;

// Control field encodings for modulo 8, Table 2-7, with N(S), N(R) and the P/F bit (bit 5) clear.
// Only I, RR, REJ, SABM and UA are used for now
export const LAPB_FRAME = {
  // Information transfer: bit 1 = 0, bits 2-4 N(S), bit 5 P, bits 6-8 N(R)
  I: 0x00,

  // Supervisory: bits 1-2 = 10, bits 3-4 the function, bits 6-8 N(R)
  RR: 0x01,
  RNR: 0x05,
  REJ: 0x09,

  // Unnumbered: bits 1-2 = 11, the rest modifiers
  SABM: 0x2F, // command
  DISC: 0x43, // command
  DM: 0x0F, // response
  UA: 0x63, // response
  FRMR: 0x87, // response
} as const;

export type LapbFrameType = typeof LAPB_FRAME[keyof typeof LAPB_FRAME];

export interface LapbFrame {
  // Real fields
  address: number; // LAPB_ADDRESS.A or LAPB_ADDRESS.B
  type: LapbFrameType; // the control field's type bits
  ns?: number; // N(S), I frames only
  nr?: number; // N(R), I and supervisory frames
  pf: boolean; // the P bit in commands, the F bit in responses
  data?: NetworkData; // the information field, I frames only

  // Ephemeral fields
  source: StatefulNode;
  destination: StatefulNode;
  length: number; // bytes, see getLapbFrameLength
  isCorrupted: boolean; // stands in for a failed FCS check
}
