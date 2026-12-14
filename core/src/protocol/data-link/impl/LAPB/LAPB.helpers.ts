import {
  LAPB_ADDRESS_LENGTH,
  LAPB_CONTROL_LENGTH,
  LAPB_FCS_LENGTH,
  LAPB_FLAG_LENGTH,
} from '@netsim/core/protocol/data-link/impl/LAPB/LAPB.constants';

// Both flags, address, control, information field, FCS.
// The 0 bits inserted for transparency (§2.2.2.1) are not counted
export function getLapbFrameLength(informationLength: number): number {
  return 2 * LAPB_FLAG_LENGTH + LAPB_ADDRESS_LENGTH + LAPB_CONTROL_LENGTH + informationLength + LAPB_FCS_LENGTH;
}
