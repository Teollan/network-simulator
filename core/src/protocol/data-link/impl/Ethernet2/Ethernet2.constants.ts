export const ETHERNET2_HEADER_LENGTH = 14; // bytes: destination MAC 6, source MAC 6, EtherType 2
export const ETHERNET2_FCS_LENGTH = 4; // bytes, CRC-32
export const ETHERNET2_MIN_PAYLOAD_LENGTH = 46; // bytes: shorter payloads are padded, so no frame is under 64 B
export const ETHERNET2_MAX_PAYLOAD_LENGTH = 1500; // bytes
