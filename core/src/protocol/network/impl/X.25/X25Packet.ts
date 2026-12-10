import type { TransportData } from '@netsim/core/protocol/transport/TransportData';

// Packet Type Identifiers for modulo 8, ITU-T X.25 (10/96) Table 5-2.
// Both directions of an exchange share a code: the name is the DTE -> DCE one, the DCE -> DTE one is in the comment.
// DATA, RR, RNR and REJ are type bits only: the rest of their octet carries P(R) (and P(S) and M for DATA),
// so match them under PACKET_TYPE_IDENTIFIER_MASK rather than by the whole octet.
export const PTI = {
  // Call set-up and clearing
  CALL_REQUEST: 0x0B, // incoming call
  CALL_ACCEPTED: 0x0F, // call connected
  CLEAR_REQUEST: 0x13, // clear indication
  CLEAR_CONFIRMATION: 0x17,

  // Data and interrupt
  DATA: 0x00, // bit 1 = 0; bits 8-6 P(R), bit 5 M, bits 4-2 P(S)
  INTERRUPT: 0x23,
  INTERRUPT_CONFIRMATION: 0x27,

  // Flow control and reset
  RR: 0x01, // bits 8-6 P(R)
  RNR: 0x05, // bits 8-6 P(R)
  REJ: 0x09, // bits 8-6 P(R); DTE -> DCE only, not available on every network
  RESET_REQUEST: 0x1B, // reset indication
  RESET_CONFIRMATION: 0x1F,

  // Restart
  RESTART_REQUEST: 0xFB, // restart indication
  RESTART_CONFIRMATION: 0xFF,

  // Diagnostic
  DIAGNOSTIC: 0xF1, // DCE -> DTE only, not available on every network
} as const;

// the bits of the octet that hold the packet type, for the types that share it with sequence numbers
export const PTI_MASK = {
  DATA: 0x01,
  RR: 0x1F,
  RNR: 0x1F,
  REJ: 0x1F,
} as const;

export const X25_HEADER_LENGTH = 3; // bytes

// General Format Identifier for modulo 8 sequence numbering, Q, D and A bits clear (Table 5-1)
export const GFI_MODULO_8 = 0x1;

// Address block of call set-up packets (§5.2.1, Figure 5-4); real X.25 carries the addresses as BCD digits
// after an octet holding both their lengths
export interface X25AddressBlock {
  called: number; // called DTE address (8 bits)
  calling: number; // calling DTE address (8 bits)
}

export interface X25Packet {
  gfi: number; // General Format Indicator (4 bits)
  lcgn: number; // Logical Channel Group Number (4 bits)
  lcn: number; // Logical Channel Number (8 bits)
  pti: number; // Packet Type Identifier (8 bits)

  // Ephemeral field: real X.25 has no length field, the data link frame delimits the packet.
  // Header and address block count towards it.
  // TODO: remove once the packet length is derived instead of carried
  length: number; // bytes

  address?: X25AddressBlock; // only present in call set-up packets
  data?: TransportData;
}
