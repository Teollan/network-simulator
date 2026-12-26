import { LINK_TYPE } from '@netsim/core/network/Link';
import { LAPB_DEFAULT_WINDOW } from '@netsim/core/protocol/data-link/impl/LAPB/LAPB.constants';
import { getLapbFrameLength } from '@netsim/core/protocol/data-link/impl/LAPB/LAPB.helpers';
import type {
  LapbLowerBoundary,
  LapbUpperBoundary,
} from '@netsim/core/protocol/data-link/impl/LAPB/LAPB.services';
import { LapbDataLink } from '@netsim/core/protocol/data-link/impl/LAPB/LapbDataLink';
import { LAYER } from '@netsim/core/protocol/Layer';
import type {
  Protocol,
  Service,
} from '@netsim/core/protocol/Protocol';
import {
  type RelativeSimulationEvent,
  SIMULATION_EVENT,
} from '@netsim/core/simulation/events/SimulationEvent';
import {
  makeBufferChangeEvent,
  makeRequestEvent,
} from '@netsim/core/simulation/events/SimulationEvent.helpers';
import { TURNAROUND_DELAY } from '@netsim/core/simulation/simulation.constants';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';
import { Serial } from '@netsim/core/util/Serial';

export interface LapbConfig {
  t1: number; // ms, must outlast a frame's transmission, the round trip and the answer (§2.4.9.1)
  k?: number; // the most I frames outstanding, at most 7
}

// TODO: I have no ide WTF is going on here. I need to read it properly.
// LAPB, basic (modulo 8) operation, ITU-T X.25 (10/96) clause 2: one data link per line, set up on first use,
// numbered and acknowledged I frames, REJ and T1 recovery. Line control is the same as Ethernet II's:
// one queue per line, deferring to a busy line, turn-taking on half-duplex lines
export class LAPB implements Protocol<LapbUpperBoundary, LapbLowerBoundary> {
  readonly id = 'data_link::lapb';
  readonly layer = LAYER.DATA_LINK;
  readonly host: StatefulNode;

  above: Protocol<Service, LapbUpperBoundary> | null = null;
  below: Protocol<LapbLowerBoundary, Service> | null = null;

  private readonly t1: number;
  private readonly k: number;

  private readonly timers = new Serial(); // T1s
  private dataLinks = new Map<StatefulNode, LapbDataLink>(); // one per line, by peer
  private dataLinksByTimerId = new Map<number, LapbDataLink>();
  private reportedLengths = new Map<StatefulNode, number>(); // queue lengths last put in the trace, by peer

  constructor(host: StatefulNode, config: LapbConfig) {
    this.host = host;
    this.t1 = config.t1;
    this.k = config.k ?? LAPB_DEFAULT_WINDOW;
  }

  onRequest({ data, context }: LapbUpperBoundary['request']): RelativeSimulationEvent[] {
    const dataLink = this.dataLinkTo(context.next);

    return this.settle(dataLink, dataLink.send(data, context.length));
  }

  onIndication({ data: frame, context }: LapbLowerBoundary['indication']): RelativeSimulationEvent[] {
    // a frame failing the FCS check is discarded and nothing is done about it (§2.3.5.3)
    if (context.corrupted) {
      return [];
    }

    const dataLink = this.dataLinkTo(context.previous);

    return this.settle(dataLink, dataLink.receive(frame, context.length - getLapbFrameLength(0)));
  }

  // the frame is off the line, which is free again
  onConfirm({ context }: LapbLowerBoundary['confirm']): RelativeSimulationEvent[] {
    return this.pump(context.next, false);
  }

  onTimer(timerId: number): RelativeSimulationEvent[] {
    const dataLink = this.dataLinksByTimerId.get(timerId);

    if (!dataLink) {
      return [];
    }

    return this.settle(dataLink, dataLink.timeout(timerId));
  }

  getQueueLength(peer: StatefulNode): number {
    return this.dataLinkTo(peer).queueLength;
  }

  // asks this end's physical layer to send the next frame for the line to the peer, also when the peer's end
  // hands it the turn on a half-duplex line; with the timer events building the frame caused, null if nothing is owed
  transmitNextTo(peer: StatefulNode, delay: number): RelativeSimulationEvent[] | null {
    const dataLink = this.dataLinkTo(peer);
    const next = dataLink.takeNextFrame();

    if (!next) {
      return null;
    }

    if (!this.below) {
      throw Error('LAPB protocol is not connected to a physical layer!');
    }

    this.track(dataLink, next.events);

    return [...next.events, makeRequestEvent(this.below, {
      data: next.frame,
      context: {
        next: peer,
        length: next.length,
      },
    }, delay), ...this.reportBuffer(peer)];
  }

  // a data link asks for the line in the middle of handling an event, so the line is asked for once it is done
  private settle(dataLink: LapbDataLink, events: RelativeSimulationEvent[]): RelativeSimulationEvent[] {
    this.track(dataLink, events);

    const pumped = dataLink.takePumpRequest() ? this.pump(dataLink.peer, true) : [];

    return [...events, ...pumped, ...this.reportBuffer(dataLink.peer)];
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

    return next;
  }

  private pickSameDirection(peer: StatefulNode): RelativeSimulationEvent[] | null {
    return this.transmitNextTo(peer, 0);
  }

  // Turn-taking: the other side goes first if it has frames waiting,
  // paying the turnaround for both ends to switch between transmit and receive
  private pickHalfDuplexHandover(peer: StatefulNode): RelativeSimulationEvent[] | null {
    return this.peerOf(peer).transmitNextTo(this.host, TURNAROUND_DELAY) ?? this.pickSameDirection(peer);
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

  // a buffer change event for the trace if the line's queue has grown or shrunk since the last one
  private reportBuffer(peer: StatefulNode): RelativeSimulationEvent[] {
    const length = this.getQueueLength(peer);

    if (length === (this.reportedLengths.get(peer) ?? 0)) {
      return [];
    }

    this.reportedLengths.set(peer, length);

    return [makeBufferChangeEvent(this, peer, length)];
  }

  // TODO: this sucks
  private peerOf(peer: StatefulNode): LAPB {
    return peer.stack.dataLink as unknown as LAPB;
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
