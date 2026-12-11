import { LINK_TYPE } from '@netsim/core/network/Link';
import {
  DATA_LINK_ACTION,
  type DataLinkAction,
} from '@netsim/core/protocol/data-link/DataLinkAction';
import type { DataLinkProtocol } from '@netsim/core/protocol/data-link/DataLinkProtocol';
import { LapbDataLink } from '@netsim/core/protocol/data-link/impl/LAPB/LapbDataLink';
import type { LapbFrame } from '@netsim/core/protocol/data-link/impl/LAPB/LapbFrame';
import type { NetworkData } from '@netsim/core/protocol/network/NetworkData';
import { TURNAROUND_DELAY } from '@netsim/core/simulation/simulation.constants';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';
import { Serial } from '@netsim/core/util/Serial';

export {
  getLapbFrameLength,
  LAPB_ADDRESS,
  LAPB_ADDRESS_LENGTH,
  LAPB_CONTROL_LENGTH,
  LAPB_FCS_LENGTH,
  LAPB_FLAG_LENGTH,
  LAPB_FRAME,
  LAPB_MODULUS,
} from '@netsim/core/protocol/data-link/impl/LAPB/LapbFrame';

// All networks support 7 outstanding I frames for modulo 8 (§2.4.9.6)
export const LAPB_DEFAULT_WINDOW = 7;

export interface LapbConfig {
  t1: number; // ms, must outlast a frame's transmission, the round trip and the answer (§2.4.9.1)
  k?: number; // the most I frames outstanding, at most 7
}

interface NextTransmission {
  frame: LapbFrame;
  delay: number;
  actions: DataLinkAction[];
}

// TODO: I have no ide WTF is going on here. I need to read it properly.
// LAPB, basic (modulo 8) operation, ITU-T X.25 (10/96) clause 2: one data link per line, set up on first use,
// numbered and acknowledged I frames, REJ and T1 recovery. Line control is the same as Ethernet II's:
// one queue per line, deferring to a busy line, turn-taking on half-duplex lines
export class LAPB implements DataLinkProtocol {
  private readonly host: StatefulNode;
  private readonly t1: number;
  private readonly k: number;

  private readonly timers = new Serial();
  private dataLinks = new Map<StatefulNode, LapbDataLink>(); // one per line, by peer
  private dataLinksByTimerId = new Map<number, LapbDataLink>();

  constructor(host: StatefulNode, config: LapbConfig) {
    this.host = host;
    this.t1 = config.t1;
    this.k = config.k ?? LAPB_DEFAULT_WINDOW;
  }

  onSend(packet: NetworkData, next: StatefulNode): DataLinkAction[] {
    const dataLink = this.dataLinkTo(next);

    return this.track(dataLink, dataLink.send(packet));
  }

  onPump(peer: StatefulNode, listenBeforeTalk: boolean): DataLinkAction[] {
    const link = this.host.getLinkTo(peer);

    if (listenBeforeTalk && link.isBusy) {
      // both ends of a shared half-duplex line can ask for it at the same moment: the loser defers,
      // like carrier sense in CSMA, and the handover pump picks its frame up later
      return [];
    }

    const next = !listenBeforeTalk && link.type === LINK_TYPE.HALF_DUPLEX
      ? this.pickHalfDuplexHandover(peer)
      : this.pickSameDirection(peer);

    if (!next) {
      link.isBusy = false;

      return [];
    }

    link.isBusy = true;

    return [...next.actions, {
      kind: DATA_LINK_ACTION.TRANSMIT,
      frame: next.frame,
      delay: next.delay,
    }];
  }

  onReceive(frame: LapbFrame): DataLinkAction[] {
    // a frame failing the FCS check is discarded and nothing is done about it (§2.3.5.3)
    if (frame.isCorrupted) {
      return [];
    }

    const dataLink = this.dataLinkTo(frame.source);

    return this.track(dataLink, dataLink.receive(frame));
  }

  onTimeout(timerId: number): DataLinkAction[] {
    const dataLink = this.dataLinksByTimerId.get(timerId);

    if (!dataLink) {
      return [];
    }

    return this.track(dataLink, dataLink.timeout(timerId));
  }

  getQueueLength(peer: StatefulNode): number {
    return this.dataLinkTo(peer).queueLength;
  }

  // the next frame for the line to the peer, for when the peer's end takes its turn on a half-duplex line
  takeNextFrameTo(peer: StatefulNode): {
    frame: LapbFrame;
    actions: DataLinkAction[]
  } | null {
    const dataLink = this.dataLinkTo(peer);
    const next = dataLink.takeNextFrame();

    if (next) {
      this.track(dataLink, next.actions);
    }

    return next;
  }

  private pickSameDirection(peer: StatefulNode): NextTransmission | null {
    const next = this.takeNextFrameTo(peer);

    return next
      ? {
        ...next,
        delay: 0,
      }
      : null;
  }

  // Turn-taking: the other side goes first if it has frames waiting,
  // paying the turnaround for both ends to switch between transmit and receive
  private pickHalfDuplexHandover(peer: StatefulNode): NextTransmission | null {
    const other = peer.dataLinkProtocol as LAPB; // one stack per simulation, so the peer runs LAPB too

    const opposite = other.takeNextFrameTo(this.host);

    if (opposite) {
      return {
        ...opposite,
        delay: TURNAROUND_DELAY,
      };
    }

    return this.pickSameDirection(peer);
  }

  // remembers which data link runs each timer
  private track(dataLink: LapbDataLink, actions: DataLinkAction[]): DataLinkAction[] {
    for (const action of actions) {
      if (action.kind === DATA_LINK_ACTION.TIMER_START) {
        this.dataLinksByTimerId.set(action.timerId, dataLink);
      } else if (action.kind === DATA_LINK_ACTION.TIMER_CANCEL) {
        this.dataLinksByTimerId.delete(action.timerId);
      }
    }

    return actions;
  }

  private dataLinkTo(peer: StatefulNode): LapbDataLink {
    let dataLink = this.dataLinks.get(peer);

    if (!dataLink) {
      this.host.getLinkTo(peer); // throws unless the peer is a neighbour

      const { bufferSize } = this.host;

      dataLink = new LapbDataLink(this.host, peer, {
        t1: this.t1,
        k: this.k,
        capacity: bufferSize.overrides?.[peer.id] ?? bufferSize.default,
        timers: this.timers,
      });
      this.dataLinks.set(peer, dataLink);
    }

    return dataLink;
  }
}
