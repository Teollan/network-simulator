import type { ApplicationMessage } from '@netsim/core/protocol/application/ApplicationData';
import {
  classifySegment,
  getSegmentEnd,
  makeAck,
  makeData,
  makeSyn,
  makeSynAck,
  SEGMENT_KIND,
  type TcpSegment,
} from '@netsim/core/protocol/transport/impl/TCP/TcpSegment';
import { CLOSED } from '@netsim/core/protocol/transport/impl/TCP/states/Closed';
import { ESTABLISHED } from '@netsim/core/protocol/transport/impl/TCP/states/Established';
import type { TcpState } from '@netsim/core/protocol/transport/impl/TCP/states/TcpState';
import {
  TRANSPORT_ACTION,
  type TransportAction,
} from '@netsim/core/protocol/transport/TransportAction';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';
import type { Serial } from '@netsim/core/util/Serial';

export interface TcbConfig {
  mss: number; // bytes
  timeout: number; // ms
  timers: Serial;
}

export class TCB {
  readonly host: StatefulNode;
  readonly peer: StatefulNode;
  private readonly config: TcbConfig;

  state: TcpState = CLOSED;

  private readonly pending: ApplicationMessage[] = [];
  private readonly retransmits = new Map<number, TcpSegment>();

  // one byte stream per direction, numbered from the start of the connection
  private sendNext = 0;
  private receiveNext = 0;

  // segments past a gap, waiting for it to fill
  private readonly outOfOrder = new Map<number, TcpSegment>();
  // the bytes of the inbound message consumed so far
  private inboundLength = 0;

  private actions: TransportAction[] = [];

  constructor(host: StatefulNode, peer: StatefulNode, config: TcbConfig) {
    this.host = host;
    this.peer = peer;
    this.config = config;
  }

  send(message: ApplicationMessage): TransportAction[] {
    this.state.onSend(this, message);

    return this.drain();
  }

  receive(segment: TcpSegment): TransportAction[] {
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
        this.state.onData(this, segment);
        break;
    }

    return this.drain();
  }

  timeout(timerId: number): TransportAction[] {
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

  // slices the message into the stream; the last slice tells the receiver where the message ends
  transmit({ data }: ApplicationMessage) {
    const { mss } = this.config;

    for (let offset = 0; offset < data.length; offset += mss) {
      const payload = Math.min(mss, data.length - offset);

      this.sendTracked(makeData(this.host, this.peer, this.sendNext, {
        id: data.id,
        length: payload,
        isLast: offset + payload === data.length,
      }));

      this.sendNext += payload;
    }
  }

  // consumes the stream in order and ACKs every segment cumulatively;
  // a message is delivered once its last slice is consumed, so a gap holds back every message behind it
  acceptData(segment: TcpSegment) {
    // anything below receiveNext was consumed already: a duplicate, only ACKed again
    if (segment.sequence >= this.receiveNext) {
      this.outOfOrder.set(segment.sequence, segment);
    }

    while (this.outOfOrder.has(this.receiveNext)) {
      const next = this.outOfOrder.get(this.receiveNext)!;

      this.outOfOrder.delete(this.receiveNext);
      this.consume(next);
    }

    this.sendOnce(makeAck(this.host, this.peer, this.receiveNext));
  }

  // stops retransmitting every data segment the ACK covers
  acceptAck({ acknowledgement }: TcpSegment) {
    this.cancelTimers((segment) => (
      !segment.flags.syn && getSegmentEnd(segment) <= acknowledgement
    ));
  }

  private consume({ data }: TcpSegment) {
    if (!data) {
      return;
    }

    this.receiveNext += data.length;
    this.inboundLength += data.length;

    if (data.isLast) {
      this.actions.push({
        kind: TRANSPORT_ACTION.RECEIVE,
        data: {
          id: data.id,
          length: this.inboundLength,
        },
      });

      this.inboundLength = 0;
    }
  }

  private sendOnce(segment: TcpSegment) {
    this.actions.push({
      kind: TRANSPORT_ACTION.SEND,
      data: segment,
    });
  }

  private sendTracked(segment: TcpSegment) {
    const timerId = this.config.timers.next();

    this.sendOnce(segment);
    this.retransmits.set(timerId, segment);

    this.actions.push({
      kind: TRANSPORT_ACTION.TIMER_START,
      timerId,
      time: this.config.timeout,
    });
  }

  private cancelTimers(isCovered: (segment: TcpSegment) => boolean) {
    for (const [timerId, segment] of this.retransmits) {
      if (isCovered(segment)) {
        this.retransmits.delete(timerId);

        this.actions.push({
          kind: TRANSPORT_ACTION.TIMER_CANCEL,
          timerId,
        });
      }
    }
  }

  private drain(): TransportAction[] {
    return this.actions.splice(0);
  }
}
