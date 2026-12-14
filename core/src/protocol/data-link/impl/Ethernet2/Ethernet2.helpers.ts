import {
  ETHERNET2_FCS_LENGTH,
  ETHERNET2_HEADER_LENGTH,
  ETHERNET2_MIN_PAYLOAD_LENGTH,
} from '@netsim/core/protocol/data-link/impl/Ethernet2/Ethernet2.constants';

// Header, payload padded to the minimum, FCS: 64 to 1518 B.
// The preamble with its start delimiter (8 B) and the inter-frame gap (12 B) are not counted
export function getEthernet2FrameLength(payloadLength: number): number {
  return ETHERNET2_HEADER_LENGTH + Math.max(payloadLength, ETHERNET2_MIN_PAYLOAD_LENGTH) + ETHERNET2_FCS_LENGTH;
}
