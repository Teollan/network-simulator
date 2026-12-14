import type { Operation } from '@netsim/core/protocol/Protocol';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';

// What the physical layer offers a data link. The physical layer is simulation events (PHYSICAL_TX_START to
// PHYSICAL_RX_END), not a protocol: a data link starts a transmission with a PHYSICAL_TX_START event, the frame
// comes up at the far end as an indication, and the sender learns the line is free through the timer it named
// in the transmission
export interface PhysicalService<Frame = unknown> {
  request: never;
  indication: Operation<Frame, {
    previous: StatefulNode;
    length: number; // bytes
    corrupted: boolean;
  }>;
  response: never;
  confirm: never;
}
