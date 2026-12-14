import type {
  LapbDataLink,
  OutgoingFrame,
} from '@netsim/core/protocol/data-link/impl/LAPB/LapbDataLink';
import type { LapbFrame } from '@netsim/core/protocol/data-link/impl/LAPB/LAPB.frame';
import { InformationTransfer } from '@netsim/core/protocol/data-link/impl/LAPB/states/InformationTransfer';

// The timer recovery condition of the information transfer phase (§2.4.5.9): the oldest unacknowledged I frame
// went out again with P = 1, and nothing else is sent until a supervisory response with F = 1 says where to resume
class TimerRecovery extends InformationTransfer {
  readonly name = 'TIMER_RECOVERY';
  readonly isPolling = true;

  onSupervisory(dataLink: LapbDataLink, frame: LapbFrame, isCommand: boolean) {
    if (!isCommand && frame.pf) {
      dataLink.recover(frame);
    } else {
      // a REJ with F = 0 is not acted on: the response to the poll says where to resume
      dataLink.acceptAcknowledgement(frame, isCommand);
    }
  }

  onTimeout(dataLink: LapbDataLink) {
    dataLink.poll();
  }

  nextIFrame(dataLink: LapbDataLink): OutgoingFrame | null {
    return dataLink.nextPoll();
  }
}

export const TIMER_RECOVERY: InformationTransfer = new TimerRecovery();
