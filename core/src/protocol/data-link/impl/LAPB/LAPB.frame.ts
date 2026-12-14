import type { LapbFrameType } from '@netsim/core/protocol/data-link/impl/LAPB/LAPB.constants';

export interface LapbFrame<Data = unknown> {
  address: number; // LAPB_ADDRESS.A or LAPB_ADDRESS.B
  type: LapbFrameType; // the control field's type bits
  ns?: number; // N(S), I frames only
  nr?: number; // N(R), I and supervisory frames
  pf: boolean; // the P bit in commands, the F bit in responses
  data?: Data; // the information field, I frames only
}
