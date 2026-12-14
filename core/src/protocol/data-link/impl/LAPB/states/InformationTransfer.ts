import type {
  LapbDataLink,
  OutgoingFrame,
} from '@netsim/core/protocol/data-link/impl/LAPB/LapbDataLink';
import type { LapbFrame } from '@netsim/core/protocol/data-link/impl/LAPB/LAPB.frame';
import { LapbState } from '@netsim/core/protocol/data-link/impl/LAPB/states/LapbState';

// The information transfer phase (§2.4.5)
export class InformationTransfer extends LapbState {
  readonly name: string = 'INFORMATION_TRANSFER';

  onIFrame(dataLink: LapbDataLink, frame: LapbFrame, informationLength: number) {
    dataLink.acceptIFrame(frame, informationLength);
  }

  onSupervisory(dataLink: LapbDataLink, frame: LapbFrame, isCommand: boolean) {
    dataLink.acceptSupervisory(frame, isCommand);
  }

  onTimeout(dataLink: LapbDataLink) {
    dataLink.startRecovery();
  }

  nextIFrame(dataLink: LapbDataLink): OutgoingFrame | null {
    return dataLink.nextIFrame();
  }
}

export const INFORMATION_TRANSFER: LapbState = new InformationTransfer();
