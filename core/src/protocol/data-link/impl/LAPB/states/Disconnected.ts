import type { LapbDataLink } from '@netsim/core/protocol/data-link/impl/LAPB/LapbDataLink';
import { LapbState } from '@netsim/core/protocol/data-link/impl/LAPB/states/LapbState';

// The disconnected phase (§2.4.4.4): the link is set up on first use, by either end
class Disconnected extends LapbState {
  readonly name = 'DISCONNECTED';

  onSend(dataLink: LapbDataLink) {
    dataLink.open();
  }
}

export const DISCONNECTED: LapbState = new Disconnected();
