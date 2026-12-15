import type {
  ApplicationData,
  ApplicationMessage,
} from '@netsim/core/protocol/application/impl/SimulationApplicationProtocol/SimulationApplicationProtocol.data';
import {
  SEGMENT_KIND,
  TCP_HEADER_LENGTH,
} from '@netsim/core/protocol/transport/impl/TCP/TCP.constants';
import {
  classifySegment,
  getSegmentEnd,
  isSyn,
  makeAck,
  makeData,
  makeSyn,
  makeSynAck,
} from '@netsim/core/protocol/transport/impl/TCP/TCP.helpers';
import type { TcpSegment } from '@netsim/core/protocol/transport/impl/TCP/TCP.segment';
import { CLOSED } from '@netsim/core/protocol/transport/impl/TCP/states/Closed';
import { ESTABLISHED } from '@netsim/core/protocol/transport/impl/TCP/states/Established';
import type { TcpState } from '@netsim/core/protocol/transport/impl/TCP/states/TcpState';
import type { TCP } from '@netsim/core/protocol/transport/impl/TCP/TCP';
import type { TcpLowerBoundary } from '@netsim/core/protocol/transport/impl/TCP/TCP.services';
import type { RelativeSimulationEvent } from '@netsim/core/simulation/events/SimulationEvent';
import {
  makeIndicationEvent,
  makeRequestEvent,
  makeTimerCancelEvent,
  makeTimerEvent,
} from '@netsim/core/simulation/events/SimulationEvent.helpers';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';
import type { Serial } from '@netsim/core/util/Serial';
import {
  count,
  not,
} from '@netsim/core/util/functional';

export interface TcbConfig {
  mss: number; // bytes
  timeout: number; // ms
  window: number; // segments
  timers: Serial;
}

export class TCB {
  readonly host: StatefulNode;
  readonly peer: StatefulNode;

  private readonly tcp: TCP;
  private readonly config: TcbConfig;

  state: TcpState = CLOSED;

  private readonly pending: ApplicationMessage[] = [];
  private readonly unsent: TcpSegment[] = [];
  private readonly retransmits = new Map<number, TcpSegment>();

  // one byte stream per direction, numbered from the start of the connection
  private sendNext = 0;
  private receiveNext = 0;

  // segments past a gap, waiting for it to fill
  private readonly outOfOrder = new Map<number, TcpSegment>();
  // the bytes of the inbound message consumed so far
  private inboundLength = 0;

  private events: RelativeSimulationEvent[] = [];

  constructor(tcp: TCP, host: StatefulNode, peer: StatefulNode, config: TcbConfig) {
    this.tcp = tcp;
    this.host = host;
    this.peer = peer;
    this.config = config;
  }

  send(message: ApplicationMessage): RelativeSimulationEvent[] {
    this.state.onSend(this, message);

    return this.drain();
  }

  receive(segment: TcpSegment, context: TcpLowerBoundary['indication']['context']): RelativeSimulationEvent[] {
    switch (classifySegment(segment)) {
      case SEGMENT_KIND.SYN:
        this.state.onSyn(this);
        break;

      case SEGMENT_KIND.SYN_ACK:
        this.state.onSynAck(this);
        break;

      case SEGMENT_KIND.ACK:
        this.state.onAck(this, segment);
        break;

      case SEGMENT_KIND.DATA:
        this.state.onData(this, segment, context);
        break;
    }

    return this.drain();
  }

  timeout(timerId: number): RelativeSimulationEvent[] {
    const segment = this.retransmits.get(timerId);

    if (segment) {
      this.retransmits.delete(timerId);
      this.sendTracked(segment);
    }

    return this.drain();
  }

  become(state: TcpState) {
    this.state = state;
  }

  hold(message: ApplicationMessage) {
    this.pending.push(message);
  }

  establish() {
    this.cancelTimers((segment) => segment.flags.syn);
    this.become(ESTABLISHED);

    for (const message of this.pending.splice(0)) {
      this.transmit(message);
    }
  }

  sendSyn() {
    this.sendTracked(makeSyn(this.host, this.peer));
  }

  sendSynAck() {
    this.sendOnce(makeSynAck(this.host, this.peer));
  }

  sendAck() {
    this.sendOnce(makeAck(this.host, this.peer));
  }

  transmit({ data }: ApplicationMessage) {
    const { mss } = this.config;

    for (let offset = 0; offset < data.length; offset += mss) {
      const payload = Math.min(mss, data.length - offset);

      this.unsent.push(makeData(this.host, this.peer, this.sendNext, {
        id: data.id,
        length: payload,
        isLast: offset + payload === data.length,
      }));

      this.sendNext += payload;
    }

    this.fillWindow();
  }

  // consumes the stream in order and ACKs every segment cumulatively;
  // a message is delivered once its last slice is consumed, so a gap holds back every message behind it
  acceptData(segment: TcpSegment, context: TcpLowerBoundary['indication']['context']) {
    // anything below receiveNext was consumed already: a duplicate, only ACKed again
    if (segment.sequence >= this.receiveNext) {
      this.outOfOrder.set(segment.sequence, segment);
    }

    while (this.outOfOrder.has(this.receiveNext)) {
      const next = this.outOfOrder.get(this.receiveNext)!;

      this.outOfOrder.delete(this.receiveNext);
      this.consume(next, context);
    }

    this.sendOnce(makeAck(this.host, this.peer, this.receiveNext));
  }

  acceptAck({ acknowledgement }: TcpSegment) {
    this.cancelTimers((segment) => (
      !isSyn(segment) && getSegmentEnd(segment) <= acknowledgement
    ));

    this.fillWindow();
  }

  private fillWindow() {
    let inFlight = count(not(isSyn), this.retransmits.values());

    while (inFlight < this.config.window && this.unsent.length) {
      this.sendTracked(this.unsent.shift()!);
      inFlight++;
    }
  }

  private consume({ data }: TcpSegment, context: TcpLowerBoundary['indication']['context']) {
    if (!data) {
      return;
    }

    this.receiveNext += data.length;
    this.inboundLength += data.length;

    if (data.isLast) {
      this.events.push(this.indicateAbove({
        id: data.id,
        length: this.inboundLength,
      }, context));

      this.inboundLength = 0;
    }
  }

  private sendOnce(segment: TcpSegment) {
    this.events.push(this.requestBelow(segment));
  }

  private sendTracked(segment: TcpSegment) {
    const timerId = this.config.timers.next();

    this.sendOnce(segment);
    this.retransmits.set(timerId, segment);

    this.events.push(makeTimerEvent(this.tcp, timerId, this.config.timeout));
  }

  private cancelTimers(isCovered: (segment: TcpSegment) => boolean) {
    for (const [timerId, segment] of this.retransmits) {
      if (isCovered(segment)) {
        this.retransmits.delete(timerId);

        this.events.push(makeTimerCancelEvent(this.tcp, timerId));
      }
    }
  }

  private requestBelow(segment: TcpSegment): RelativeSimulationEvent {
    if (!this.tcp.below) {
      throw Error('TCP protocol is not connected to a network layer!');
    }

    return makeRequestEvent(this.tcp.below, {
      data: segment,
      context: {
        source: segment.source,
        destination: segment.destination,
        length: TCP_HEADER_LENGTH + (segment.data?.length ?? 0),
      },
    });
  }

  private indicateAbove(
    data: ApplicationData,
    context: TcpLowerBoundary['indication']['context'],
  ): RelativeSimulationEvent {
    if (!this.tcp.above) {
      throw Error('TCP protocol is not connected to an application!');
    }

    return makeIndicationEvent(this.tcp.above, {
      data,
      context,
    });
  }

  private drain(): RelativeSimulationEvent[] {
    return this.events.splice(0);
  }
}
