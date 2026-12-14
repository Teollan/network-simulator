import type { LAPB } from '@netsim/core/protocol/data-link/impl/LAPB/LAPB';
import {
  LAPB_ADDRESS,
  LAPB_FRAME,
  LAPB_MODULUS,
  type LapbFrameType,
} from '@netsim/core/protocol/data-link/impl/LAPB/LAPB.constants';
import type { LapbFrame } from '@netsim/core/protocol/data-link/impl/LAPB/LAPB.frame';
import { getLapbFrameLength } from '@netsim/core/protocol/data-link/impl/LAPB/LAPB.helpers';
import { DISCONNECTED } from '@netsim/core/protocol/data-link/impl/LAPB/states/Disconnected';
import { INFORMATION_TRANSFER } from '@netsim/core/protocol/data-link/impl/LAPB/states/InformationTransfer';
import type { LapbState } from '@netsim/core/protocol/data-link/impl/LAPB/states/LapbState';
import { LINK_SETUP } from '@netsim/core/protocol/data-link/impl/LAPB/states/LinkSetup';
import { TIMER_RECOVERY } from '@netsim/core/protocol/data-link/impl/LAPB/states/TimerRecovery';
import {
  PACKET_DROP_REASON,
  type RelativeSimulationEvent,
} from '@netsim/core/simulation/events/SimulationEvent';
import {
  makeDropEvent,
  makeIndicationEvent,
  makeTimerCancelEvent,
  makeTimerEvent,
} from '@netsim/core/simulation/events/SimulationEvent.helpers';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';
import { Queue } from '@netsim/core/util/Queue';
import type { Serial } from '@netsim/core/util/Serial';

export interface LapbDataLinkConfig {
  lapb: LAPB; // the owner: packets go up through it, timers are set on it
  t1: number; // ms
  k: number; // the most I frames outstanding
  capacity: number; // packets waiting for their first transmission
  timers: Serial;
}

// a packet with its length, which the information field carries no record of
interface QueuedPacket {
  packet: unknown;
  length: number; // bytes
}

// a frame for the line, with its length for the physical layer
export interface OutgoingFrame {
  frame: LapbFrame;
  length: number; // bytes, the whole frame
}

function mod(value: number): number {
  return ((value % LAPB_MODULUS) + LAPB_MODULUS) % LAPB_MODULUS;
}

// One end of the LAPB data link on one line: its phase, sequence numbers, the frames it owes and its T1
export class LapbDataLink {
  private readonly lapb: LAPB;
  readonly host: StatefulNode;
  readonly peer: StatefulNode;
  private readonly config: LapbDataLinkConfig;

  // the lower node id plays the DTE (address A), the same tie-break as the packet layer's channel numbers
  private readonly address: number;
  private readonly peerAddress: number;

  state: LapbState = DISCONNECTED;

  private readonly outbox: Queue<QueuedPacket>;
  // the numbered I frames from V(A) on: sent and unacknowledged, or to be sent again after going back
  private readonly window: QueuedPacket[] = [];

  private vs = 0; // V(S)
  private vr = 0; // V(R)
  private va = 0; // the last N(R) received: every I frame below it is acknowledged
  private sentEnd = 0; // one past the highest N(S) sent; the internal variable x of §2.4.5.9

  // frames owed to the other end, built when the line takes them so their N(R) is current
  private sabmOwed = false;
  private uaOwed: { final: boolean } | null = null;
  private rejectOwed = false;
  private finalOwed = false; // the next response must have F = 1
  private ackOwed = false; // an accepted I frame is not acknowledged yet
  private pollOwed = false; // the oldest unacknowledged I frame goes out again with P = 1

  private rejectSent = false; // the "sent REJ" condition: one REJ until the requested frame arrives

  private t1: number | null = null;

  // the line should be asked for once the current event is handled
  private pumpOwed = false;

  private events: RelativeSimulationEvent[] = [];

  constructor(host: StatefulNode, peer: StatefulNode, config: LapbDataLinkConfig) {
    this.lapb = config.lapb;
    this.host = host;
    this.peer = peer;
    this.config = config;

    const isDte = host.id < peer.id;

    this.address = isDte ? LAPB_ADDRESS.A : LAPB_ADDRESS.B;
    this.peerAddress = isDte ? LAPB_ADDRESS.B : LAPB_ADDRESS.A;
    this.outbox = new Queue<QueuedPacket>(config.capacity);
  }

  // Events

  send(packet: unknown, length: number): RelativeSimulationEvent[] {
    if (this.outbox.isFull()) {
      return [makeDropEvent(this.lapb, packet, PACKET_DROP_REASON.BUFFER_OVERFLOW)];
    }

    this.outbox.push({
      packet,
      length,
    });
    this.state.onSend(this);
    this.pump();

    return this.drain();
  }

  // informationLength: bytes, the frame's less its overhead
  receive(frame: LapbFrame, informationLength: number): RelativeSimulationEvent[] {
    const isCommand = frame.address === this.address;

    switch (frame.type) {
      case LAPB_FRAME.I:
        this.state.onIFrame(this, frame, informationLength);
        break;

      case LAPB_FRAME.RR:
      case LAPB_FRAME.REJ:
        this.state.onSupervisory(this, frame, isCommand);
        break;

      case LAPB_FRAME.SABM:
        this.state.onSabm(this, frame);
        break;

      case LAPB_FRAME.UA:
        this.state.onUa(this);
        break;

      default:
        // RNR, DISC, DM and FRMR are never sent, see the todos in the spec
        break;
    }

    return this.drain();
  }

  timeout(timerId: number): RelativeSimulationEvent[] {
    if (timerId !== this.t1) {
      return [];
    }

    this.t1 = null;
    this.state.onTimeout(this);

    return this.drain();
  }

  // The frame the line takes next, with the timer events building it caused
  takeNextFrame(): (OutgoingFrame & { events: RelativeSimulationEvent[] }) | null {
    const next = this.nextFrame();
    const events = this.drain();

    return next
      ? {
        ...next,
        events,
      }
      : null;
  }

  // whether anything asked for the line since the last call
  takePumpRequest(): boolean {
    const isOwed = this.pumpOwed;

    this.pumpOwed = false;

    return isOwed;
  }

  // packets waiting for their first transmission, and I frames waiting to go out again
  get queueLength(): number {
    return this.outbox.length + this.window.length - Math.min(this.window.length, mod(this.vs - this.va));
  }

  // Operations, called by the states

  become(state: LapbState) {
    this.state = state;
  }

  open() {
    this.sabmOwed = true;
    this.become(LINK_SETUP);
  }

  resendSabm() {
    this.sabmOwed = true;
    this.pump();
  }

  // UA answered our SABM: both ends start numbering from 0
  connect() {
    this.cancelT1();
    this.reset();
    this.become(INFORMATION_TRANSFER);
    this.pump();
  }

  // The other end set the link up, or reset it: answer UA and start numbering from 0.
  // Outstanding I frames stay in the window and go out again under the new numbers
  acceptSabm(frame: LapbFrame) {
    this.cancelT1();
    this.reset();
    this.uaOwed = { final: frame.pf };
    this.become(INFORMATION_TRANSFER);
    this.pump();
  }

  acceptIFrame(frame: LapbFrame, informationLength: number) {
    this.acknowledge(frame.nr!);

    if (frame.pf) {
      this.finalOwed = true;
    }

    if (frame.ns === this.vr) {
      this.vr = mod(this.vr + 1);
      this.rejectSent = false;
      this.ackOwed = true;
      this.events.push(this.indicateAbove(frame.data, informationLength));
    } else if (!this.rejectSent) {
      this.rejectSent = true;
      this.rejectOwed = true;
    }

    this.pump();
  }

  acceptSupervisory(frame: LapbFrame, isCommand: boolean) {
    if (frame.type === LAPB_FRAME.REJ) {
      this.acceptReject(frame, isCommand);
    } else {
      this.acceptAcknowledgement(frame, isCommand);
    }
  }

  acceptAcknowledgement(frame: LapbFrame, isCommand: boolean) {
    if (isCommand && frame.pf) {
      this.finalOwed = true;
    }

    this.acknowledge(frame.nr!);
    this.pump();
  }

  // T1 ran out with I frames outstanding: go back to the oldest one and poll for the other end's state
  startRecovery() {
    this.become(TIMER_RECOVERY);
    this.poll();
  }

  poll() {
    this.pollOwed = true;
    this.pump();
  }

  // The response to the poll: resume from its N(R)
  recover(frame: LapbFrame) {
    this.acknowledge(frame.nr!, { restartT1: false });
    this.cancelT1();
    this.vs = this.va;
    this.pollOwed = false;
    this.become(INFORMATION_TRANSFER);
    this.pump();
  }

  nextIFrame(): OutgoingFrame | null {
    const offset = mod(this.vs - this.va);

    if (offset < this.window.length) {
      return this.makeIFrame(this.window[offset], false);
    }

    if (this.window.length < this.config.k && !this.outbox.isEmpty()) {
      const queued = this.outbox.pop()!;

      this.window.push(queued);

      return this.makeIFrame(queued, false);
    }

    return null;
  }

  nextPoll(): OutgoingFrame | null {
    if (!this.pollOwed) {
      return null;
    }

    this.pollOwed = false;
    this.vs = this.va;

    if (this.window.length) {
      return this.makeIFrame(this.window[0], true);
    }

    // everything was acknowledged meanwhile: ask with an RR command instead
    this.startT1();

    return this.makeFrame(LAPB_FRAME.RR, {
      address: this.peerAddress,
      nr: this.vr,
      pf: true,
    });
  }

  // Internals

  private nextFrame(): OutgoingFrame | null {
    if (this.uaOwed) {
      const { final } = this.uaOwed;

      this.uaOwed = null;

      return this.makeResponse(LAPB_FRAME.UA, final);
    }

    if (this.sabmOwed) {
      this.sabmOwed = false;
      this.startT1();

      return this.makeFrame(LAPB_FRAME.SABM, {
        address: this.peerAddress,
        pf: true, // to tell its UA from an unsolicited DM (§2.4.4.1)
      });
    }

    if (this.rejectOwed) {
      const final = this.finalOwed;

      this.rejectOwed = false;
      this.finalOwed = false;
      this.ackOwed = false;

      return this.makeResponse(LAPB_FRAME.REJ, final, this.vr);
    }

    if (this.finalOwed) {
      this.finalOwed = false;
      this.ackOwed = false;

      return this.makeResponse(LAPB_FRAME.RR, true, this.vr);
    }

    const iFrame = this.state.nextIFrame(this);

    if (iFrame) {
      return iFrame;
    }

    if (this.ackOwed) {
      this.ackOwed = false;

      return this.makeResponse(LAPB_FRAME.RR, false, this.vr);
    }

    return null;
  }

  private acceptReject(frame: LapbFrame, isCommand: boolean) {
    if (isCommand && frame.pf) {
      this.finalOwed = true;
    }

    // a REJ stops T1, the retransmission starts it again (§2.4.5.5)
    if (this.acknowledge(frame.nr!, { restartT1: false })) {
      this.cancelT1();
      this.vs = this.va;
    }

    this.pump();
  }

  // Takes N(R) as the acknowledgement of every I frame below it; false if it is not valid
  private acknowledge(nr: number, { restartT1 = true } = {}): boolean {
    const count = mod(nr - this.va);

    // N(R) must lie between V(A) and the highest N(S) sent (§2.3.4.10); FRMR is out of scope, so it is ignored
    if (count > mod(this.sentEnd - this.va)) {
      return false;
    }

    if (!count) {
      return true;
    }

    const resendOffset = mod(this.vs - this.va);

    this.window.splice(0, count);
    this.va = nr;

    if (count > resendOffset) {
      this.vs = nr;
    }

    this.cancelT1();

    if (restartT1 && (mod(this.sentEnd - this.va) > 0 || this.state.isPolling)) {
      this.startT1();
    }

    return true;
  }

  private makeIFrame({ packet, length }: QueuedPacket, poll: boolean): OutgoingFrame {
    const frame = this.makeFrame(LAPB_FRAME.I, {
      address: this.peerAddress,
      ns: this.vs,
      nr: this.vr,
      pf: poll,
      data: packet,
    }, length);

    this.vs = mod(this.vs + 1);

    if (mod(this.vs - this.va) > mod(this.sentEnd - this.va)) {
      this.sentEnd = this.vs;
    }

    this.ackOwed = false;
    this.startT1();

    return frame;
  }

  private makeResponse(type: LapbFrameType, final: boolean, nr?: number): OutgoingFrame {
    return this.makeFrame(type, {
      address: this.address,
      nr,
      pf: final,
    });
  }

  private makeFrame(
    type: LapbFrameType,
    fields: Pick<LapbFrame, 'address' | 'pf'> & Partial<LapbFrame>,
    informationLength = 0,
  ): OutgoingFrame {
    return {
      frame: {
        type,
        ...fields,
      },
      length: getLapbFrameLength(informationLength),
    };
  }

  private indicateAbove(data: unknown, length: number): RelativeSimulationEvent {
    if (!this.lapb.above) {
      throw Error('LAPB protocol is not connected to a network layer!');
    }

    return makeIndicationEvent(this.lapb.above, {
      data,
      context: {
        previous: this.peer,
        length,
      },
    });
  }

  private reset() {
    this.vs = 0;
    this.vr = 0;
    this.va = 0;
    this.sentEnd = 0;
    this.sabmOwed = false;
    this.rejectOwed = false;
    this.finalOwed = false;
    this.ackOwed = false;
    this.pollOwed = false;
    this.rejectSent = false;
  }

  // starts T1 unless it is already running
  private startT1() {
    if (this.t1 !== null) {
      return;
    }

    this.t1 = this.config.timers.next();
    this.events.push(makeTimerEvent(this.lapb, this.t1, this.config.t1));
  }

  private cancelT1() {
    if (this.t1 === null) {
      return;
    }

    this.events.push(makeTimerCancelEvent(this.lapb, this.t1));
    this.t1 = null;
  }

  private pump() {
    this.pumpOwed = true;
  }

  private drain(): RelativeSimulationEvent[] {
    return this.events.splice(0);
  }
}
