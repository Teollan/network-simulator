import type { LapbDataLink } from '@netsim/core/protocol/data-link/impl/LAPB/LapbDataLink';
import { LapbState } from '@netsim/core/protocol/data-link/impl/LAPB/states/LapbState';

// SABM sent, waiting for UA (§2.4.4.1): every frame but SABM and UA is ignored
class LinkSetup extends LapbState {
  readonly name = 'LINK_SETUP';

  onUa(dataLink: LapbDataLink) {
    dataLink.connect();
  }

  onTimeout(dataLink: LapbDataLink) {
    dataLink.resendSabm();
  }
}

export const LINK_SETUP: LapbState = new LinkSetup();
