import type { PhysicalService } from '@netsim/core/protocol/physical/Physical.services';
import type {
  Protocol,
  Service,
} from '@netsim/core/protocol/Protocol';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';

// One frame on its way over a line: what the PHYSICAL_* events carry from the sending data link to the receiving one
export interface Transmission {
  sender: Protocol<Service, PhysicalService>; // the data link putting the frame on the line
  receiver: Protocol<Service, PhysicalService>; // the data link at the far end
  source: StatefulNode;
  destination: StatefulNode;
  frame: unknown;
  length: number; // bytes, the whole frame
  lineTimerId: number; // the sender's timer, fired once the line is free for its next frame
  corrupted: boolean; // set by PHYSICAL_CORRUPTION while the signal is on the line
}
