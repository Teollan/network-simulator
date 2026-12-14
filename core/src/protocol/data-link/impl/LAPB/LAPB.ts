import { LINK_TYPE } from '@netsim/core/network/Link';
import { LAPB_DEFAULT_WINDOW } from '@netsim/core/protocol/data-link/impl/LAPB/LAPB.constants';
import type { LapbFrame } from '@netsim/core/protocol/data-link/impl/LAPB/LAPB.frame';
import { getLapbFrameLength } from '@netsim/core/protocol/data-link/impl/LAPB/LAPB.helpers';
import type { LapbUpperBoundary } from '@netsim/core/protocol/data-link/impl/LAPB/LAPB.services';
import {
  LapbDataLink,
  type OutgoingFrame,
} from '@netsim/core/protocol/data-link/impl/LAPB/LapbDataLink';
import { LAYER } from '@netsim/core/protocol/Layer';
import type { PhysicalService } from '@netsim/core/protocol/physical/Physical.services';
import type { Transmission } from '@netsim/core/protocol/physical/Transmission';
import type {
  Protocol,
  Service,
} from '@netsim/core/protocol/Protocol';
import {
  type RelativeSimulationEvent,
  SIMULATION_EVENT,
} from '@netsim/core/simulation/events/SimulationEvent';
import { TURNAROUND_DELAY } from '@netsim/core/simulation/simulation.constants';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';
import { Serial } from '@netsim/core/util/Serial';

export interface LapbConfig {
  t1: number; // ms, must outlast a frame's transmission, the round trip and the answer (§2.4.9.1)
  k?: number; // the most I frames outstanding, at most 7
}

// a transmission, with the timer events building its frame caused
interface TakenTransmission {
  transmission: Transmission;
  events: RelativeSimulationEvent[];
}

interface NextTransmission extends TakenTransmission {
  delay: number;
}

// TODO: I have no ide WTF is going on here. I need to read it properly.
// LAPB, basic (modulo 8) operation, ITU-T X.25 (10/96) clause 2: one data link per line, set up on first use,
// numbered and acknowledged I frames, REJ and T1 recovery. Line control is the same as Ethernet II's:
// one queue per line, deferring to a busy line, turn-taking on half-duplex lines
export class LAPB implements Protocol<LapbUpperBoundary, PhysicalService<LapbFrame>> {
  readonly id = 'data_link::lapb';
  readonly layer = LAYER.DATA_LINK;

  above: Protocol<Service, LapbUpperBoundary> | null = null;
  below: Protocol<PhysicalService<LapbFrame>, Service> | null = null; // stays empty: see PhysicalService

  private readonly host: StatefulNode;
  private readonly t1: number;
  private readonly k: number;

  private readonly timers = new Serial(); // T1s and line timers alike, so their ids never clash
  private dataLinks = new Map<StatefulNode, LapbDataLink>(); // one per line, by peer
  private dataLinksByTimerId = new Map<number, LapbDataLink>(); // T1s
  private linesByTimerId = new Map<number, StatefulNode>(); // line timers, fired once a line is free again

  constructor(host: StatefulNode, config: LapbConfig) {
    this.host = host;
    this.t1 = config.t1;
    this.k = config.k ?? LAPB_DEFAULT_WINDOW;
  }

  onRequest({ data, context }: LapbUpperBoundary['request']): RelativeSimulationEvent[] {
    const dataLink = this.dataLinkTo(context.next);

    return this.settle(dataLink, dataLink.send(data, context.length));
  }

  onIndication({ data: frame, context }: PhysicalService<LapbFrame>['indication']): RelativeSimulationEvent[] {
    // a frame failing the FCS check is discarded and nothing is done about it (§2.3.5.3)
    if (context.corrupted) {
      return [];
    }

    const dataLink = this.dataLinkTo(context.previous);

    return this.settle(dataLink, dataLink.receive(frame, context.length - getLapbFrameLength(0)));
  }

  onTimer(timerId: number): RelativeSimulationEvent[] {
    const peer = this.linesByTimerId.get(timerId);

    if (peer) {
      this.linesByTimerId.delete(timerId);

      return this.pump(peer, false);
    }

    const dataLink = this.dataLinksByTimerId.get(timerId);

    if (!dataLink) {
      return [];
    }

    return this.settle(dataLink, dataLink.timeout(timerId));
  }

  getQueueLength(peer: StatefulNode): number {
    return this.dataLinkTo(peer).queueLength;
  }

  // the next frame for the line to the peer, for when the peer's end takes its turn on a half-duplex line
  takeNextTransmissionTo(peer: StatefulNode): TakenTransmission | null {
    const dataLink = this.dataLinkTo(peer);
    const next = dataLink.takeNextFrame();

    if (!next) {
      return null;
    }

    this.track(dataLink, next.events);

    return {
      transmission: this.transmissionOf(next, peer),
      events: next.events,
    };
  }

  // a data link asks for the line in the middle of handling an event, so the line is asked for once it is done
  private settle(dataLink: LapbDataLink, events: RelativeSimulationEvent[]): RelativeSimulationEvent[] {
    this.track(dataLink, events);

    if (!dataLink.takePumpRequest()) {
      return events;
    }

    return [...events, ...this.pump(dataLink.peer, true)];
  }

  private pump(peer: StatefulNode, listenBeforeTalk: boolean): RelativeSimulationEvent[] {
    const link = this.host.getLinkTo(peer);

    if (listenBeforeTalk && link.isBusy) {
      // both ends of a shared half-duplex line can ask for it at the same moment: the loser defers,
      // like carrier sense in CSMA, and the handover picks its frame up later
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

    return [...next.events, {
      kind: SIMULATION_EVENT.PHYSICAL_TX_START,
      data: { transmission: next.transmission },
      eta: next.delay,
    }];
  }

  private pickSameDirection(peer: StatefulNode): NextTransmission | null {
    const next = this.takeNextTransmissionTo(peer);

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
    const opposite = this.peerOf(peer).takeNextTransmissionTo(this.host);

    if (opposite) {
      return {
        ...opposite,
        delay: TURNAROUND_DELAY,
      };
    }

    return this.pickSameDirection(peer);
  }

  private transmissionOf({ frame, length }: OutgoingFrame, peer: StatefulNode): Transmission {
    const lineTimerId = this.timers.next();

    this.linesByTimerId.set(lineTimerId, peer);

    return {
      sender: this,
      receiver: this.peerOf(peer),
      source: this.host,
      destination: peer,
      frame,
      length,
      lineTimerId,
      corrupted: false,
    };
  }

  // remembers which data link runs each T1
  private track(dataLink: LapbDataLink, events: RelativeSimulationEvent[]) {
    for (const event of events) {
      if (event.kind === SIMULATION_EVENT.TIMER) {
        this.dataLinksByTimerId.set(event.data.timerId, dataLink);
      } else if (event.kind === SIMULATION_EVENT.TIMER_CANCEL) {
        this.dataLinksByTimerId.delete(event.data.timerId);
      }
    }
  }

  // One stack per simulation, so the peer runs LAPB too.
  // TODO: read it off the peer's stack once nodes hold the new protocols
  private peerOf(peer: StatefulNode): LAPB {
    return peer.dataLinkProtocol as unknown as LAPB;
  }

  private dataLinkTo(peer: StatefulNode): LapbDataLink {
    let dataLink = this.dataLinks.get(peer);

    if (!dataLink) {
      this.host.getLinkTo(peer); // throws unless the peer is a neighbour

      const { bufferSize } = this.host;

      dataLink = new LapbDataLink(this.host, peer, {
        lapb: this,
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
