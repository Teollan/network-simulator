import type { LapbDataLink } from '@netsim/core/protocol/data-link/impl/LAPB/LapbDataLink';
import type { LapbFrame } from '@netsim/core/protocol/data-link/impl/LAPB/LAPB.frame';
import type { OutgoingFrame } from '@netsim/core/protocol/data-link/impl/LAPB/LapbDataLink';

export abstract class LapbState {
  abstract readonly name: string;

  // waits for a supervisory response with the F bit set, keeping T1 running until it comes
  readonly isPolling: boolean = false;

  // a packet was queued for the line
  onSend(_dataLink: LapbDataLink) {
    // ignored
  }

  // in every phase a SABM sets the link up, or resets it (§2.4.4.1, §2.4.4.5.1, §2.4.8.2)
  onSabm(dataLink: LapbDataLink, frame: LapbFrame) {
    dataLink.acceptSabm(frame);
  }

  onUa(_dataLink: LapbDataLink) {
    // ignored
  }

  onIFrame(_dataLink: LapbDataLink, _frame: LapbFrame, _informationLength: number) {
    // ignored
  }

  onSupervisory(_dataLink: LapbDataLink, _frame: LapbFrame, _isCommand: boolean) {
    // ignored
  }

  onTimeout(_dataLink: LapbDataLink) {
    // ignored
  }

  // the I frame to send next, if the phase allows one
  nextIFrame(_dataLink: LapbDataLink): OutgoingFrame | null {
    return null;
  }
}
