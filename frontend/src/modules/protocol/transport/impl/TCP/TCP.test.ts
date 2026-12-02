import {
  describe,
  expect,
  it,
} from 'vitest';
import type {
  ApplicationData,
  ApplicationMessage,
} from '@/modules/protocol/application/ApplicationData';
import {
  TRANSPORT_ACTION,
  type TransportAction,
} from '@/modules/protocol/transport/TransportAction';
import {
  TCP,
  TCP_HEADER_LENGTH,
  type TcpSegment,
} from '@/modules/protocol/transport/impl/TCP/TCP';
import { TRANSPORT_PROTOCOL } from '@/modules/protocol/transport/TransportData';
import type { StatefulNode } from '@/modules/simulation/state/StatefulNode';

// Spec for the TCP-like protocol:
// - a three-way handshake (SYN, SYN-ACK, ACK) per peer before any data, no teardown
// - every message is split into ceil(length / MSS) data segments, numbered as one byte stream per connection
// - the receiver ACKs every data segment cumulatively: the ACK carries
//   the end of the longest in-order prefix of the stream
// - messages are delivered in order, so a lost segment holds back every message behind it
// - every data segment has its own retransmission timer; an ACK cancels every timer it covers
//
// The tests drive real TCP instances against each other and only read what goes
// on the wire, so they don't depend on how the instances keep their state.

const MSS = 100; // bytes
const TIMEOUT = 50; // ms
const CONFIG = {
  mss: MSS,
  timeout: TIMEOUT,
};

// 3 data segments: [0, 100), [100, 200), [200, 250)
const MESSAGE_LENGTH = 250;

// TCP only carries node references around, it never calls into them
const A = { id: 'A' } as unknown as StatefulNode;
const B = { id: 'B' } as unknown as StatefulNode;
const C = { id: 'C' } as unknown as StatefulNode;

const SEGMENT_KIND = {
  SYN: 'SYN',
  SYN_ACK: 'SYN-ACK',
  ACK: 'ACK',
  DATA: 'DATA',
} as const;

type SegmentKind = typeof SEGMENT_KIND[keyof typeof SEGMENT_KIND];

function kindOf(segment: TcpSegment): SegmentKind {
  if (segment.flags.syn) {
    return segment.flags.ack ? SEGMENT_KIND.SYN_ACK : SEGMENT_KIND.SYN;
  }

  return segment.flags.ack ? SEGMENT_KIND.ACK : SEGMENT_KIND.DATA;
}

const isData = (segment: TcpSegment) => kindOf(segment) === SEGMENT_KIND.DATA;
const isAck = (segment: TcpSegment) => kindOf(segment) === SEGMENT_KIND.ACK;

function makeMessage(
  id: number,
  length = MESSAGE_LENGTH,
  destination = B,
): ApplicationMessage {
  return {
    source: A,
    destination,
    protocol: TRANSPORT_PROTOCOL.TCP,
    data: {
      id,
      length,
    },
  };
}

function sends(actions: TransportAction[]): TcpSegment[] {
  return actions.flatMap((action) => (
    action.kind === TRANSPORT_ACTION.SEND ? [action.data as TcpSegment] : []
  ));
}

function timerStarts(actions: TransportAction[]): TransportAction<typeof TRANSPORT_ACTION.TIMER_START>[] {
  return actions.flatMap((action) => (
    action.kind === TRANSPORT_ACTION.TIMER_START ? [action] : []
  ));
}

function receiveAll(tcp: TCP, segments: TcpSegment[]): TransportAction[] {
  return segments.flatMap((segment) => tcp.onReceive(segment));
}

// Runs the handshake by hand: returns what A emits once B's SYN-ACK arrives
function connect(a: TCP, b: TCP, message: ApplicationMessage): TransportAction[] {
  const [syn] = sends(a.onSend(message));
  const [synAck] = sends(b.onReceive(syn));

  return a.onReceive(synAck);
}

type Verdict = 'deliver' | 'drop' | 'hold';

type Filter = (segment: TcpSegment) => Verdict;

const deliverAll: Filter = () => 'deliver';

function dropFirst(match: (segment: TcpSegment) => boolean): Filter {
  let isDropped = false;

  return (segment) => {
    if (!isDropped && match(segment)) {
      isDropped = true;

      return 'drop';
    }

    return 'deliver';
  };
}

interface PendingTimer {
  host: StatefulNode;
  timerId: number;
  deadline: number;
  order: number;
}

const MAX_STEPS = 10_000;

// A zero-latency, in-order network between TCP instances with a clock for the timers.
// The filter decides the fate of every segment: delivered, lost, or held back for the test to release.
class Wire {
  now = 0;
  filter: Filter = deliverAll;

  readonly sent: TcpSegment[] = [];
  readonly held: TcpSegment[] = [];
  readonly delivered = new Map<StatefulNode, ApplicationData[]>();

  private readonly hosts = new Map<StatefulNode, TCP>();
  private readonly inFlight: TcpSegment[] = [];
  private timers: PendingTimer[] = [];
  private order = 0;

  constructor(nodes: StatefulNode[] = [A, B]) {
    for (const node of nodes) {
      this.hosts.set(node, new TCP(CONFIG));
      this.delivered.set(node, []);
    }
  }

  send(message: ApplicationMessage) {
    this.apply(message.source, this.tcp(message.source).onSend(message));
    this.flush();
  }

  // Puts segments straight on the wire, past the filter
  inject(...segments: TcpSegment[]) {
    this.inFlight.push(...segments);
    this.flush();
  }

  releaseHeld(reorder: (held: TcpSegment[]) => TcpSegment[] = (held) => held) {
    const held = this.held.splice(0);

    this.inject(...reorder(held));
  }

  advance(ms: number) {
    const until = this.now + ms;

    for (let steps = 0; ; steps++) {
      if (steps > MAX_STEPS) {
        throw Error('Timers never settle');
      }

      const [next] = this.timers
        .filter((timer) => timer.deadline <= until)
        .sort((a, b) => a.deadline - b.deadline || a.order - b.order);

      if (!next) {
        break;
      }

      this.now = next.deadline;
      this.timers = this.timers.filter((timer) => timer !== next);
      this.apply(next.host, this.tcp(next.host).onTimeout(next.timerId));
      this.flush();
    }

    this.now = until;
  }

  pendingTimers(): number {
    return this.timers.length;
  }

  sentOf(kind: SegmentKind): TcpSegment[] {
    return this.sent.filter((segment) => kindOf(segment) === kind);
  }

  private tcp(node: StatefulNode): TCP {
    return this.hosts.get(node)!;
  }

  private apply(host: StatefulNode, actions: TransportAction[]) {
    for (const action of actions) {
      switch (action.kind) {
        case TRANSPORT_ACTION.SEND: {
          const segment = action.data as TcpSegment;
          const verdict = this.filter(segment);

          this.sent.push(segment);

          if (verdict === 'deliver') {
            this.inFlight.push(segment);
          } else if (verdict === 'hold') {
            this.held.push(segment);
          }

          break;
        }

        case TRANSPORT_ACTION.RECEIVE:
          this.delivered.get(host)!.push(action.data);
          break;

        case TRANSPORT_ACTION.TIMER_START:
          this.timers.push({
            host,
            timerId: action.timerId,
            deadline: this.now + action.time,
            order: this.order++,
          });
          break;

        case TRANSPORT_ACTION.TIMER_CANCEL:
          this.timers = this.timers.filter((timer) => (
            timer.host !== host || timer.timerId !== action.timerId
          ));
          break;
      }
    }
  }

  private flush() {
    for (let steps = 0; this.inFlight.length; steps++) {
      if (steps > MAX_STEPS) {
        throw Error('Segments never stop bouncing');
      }

      const segment = this.inFlight.shift()!;

      this.apply(segment.destination, this.tcp(segment.destination).onReceive(segment));
    }
  }
}

describe('TCP', () => {
  describe('handshake', () => {
    it('should open with a SYN and hold the data back', () => {
      const tcp = new TCP(CONFIG);

      const actions = tcp.onSend(makeMessage(1));

      expect(sends(actions).map(kindOf)).toEqual([SEGMENT_KIND.SYN]);
      expect(timerStarts(actions)).toHaveLength(1);
    });

    it('should not open a second connection while the first is being set up', () => {
      const tcp = new TCP(CONFIG);

      tcp.onSend(makeMessage(1));
      const actions = tcp.onSend(makeMessage(2));

      expect(sends(actions)).toEqual([]);
    });

    it('should release every message queued during setup once established', () => {
      const a = new TCP(CONFIG);
      const b = new TCP(CONFIG);

      const [syn] = sends(a.onSend(makeMessage(1)));

      a.onSend(makeMessage(2));
      const [synAck] = sends(b.onReceive(syn));

      const data = sends(a.onReceive(synAck)).filter(isData);

      expect(new Set(data.map((segment) => segment.data!.id))).toEqual(new Set([1, 2]));
    });

    it('should cost exactly three control segments: SYN, SYN-ACK, ACK', () => {
      const wire = new Wire();

      wire.send(makeMessage(1));

      expect(wire.sent.slice(0, 3).map(kindOf)).toEqual([
        SEGMENT_KIND.SYN,
        SEGMENT_KIND.SYN_ACK,
        SEGMENT_KIND.ACK,
      ]);
      expect(wire.sentOf(SEGMENT_KIND.SYN)).toHaveLength(1);
      expect(wire.sentOf(SEGMENT_KIND.SYN_ACK)).toHaveLength(1);
    });

    it('should send no data before the SYN-ACK arrives', () => {
      const wire = new Wire();

      wire.send(makeMessage(1));

      const firstDataIndex = wire.sent.findIndex(isData);
      const synAckIndex = wire.sent.findIndex((segment) => kindOf(segment) === SEGMENT_KIND.SYN_ACK);

      expect(synAckIndex).toBeGreaterThanOrEqual(0);
      expect(firstDataIndex).toBeGreaterThan(synAckIndex);
    });

    it('should reuse the connection for later messages to the same peer', () => {
      const wire = new Wire();

      wire.send(makeMessage(1));
      wire.send(makeMessage(2));

      expect(wire.sentOf(SEGMENT_KIND.SYN)).toHaveLength(1);
      expect(wire.delivered.get(B)).toHaveLength(2);
    });

    it('should open a separate connection per peer', () => {
      const wire = new Wire([A, B, C]);

      wire.send(makeMessage(1, MESSAGE_LENGTH, B));
      wire.send(makeMessage(2, MESSAGE_LENGTH, C));

      expect(wire.sentOf(SEGMENT_KIND.SYN)).toHaveLength(2);
      expect(wire.delivered.get(B)).toHaveLength(1);
      expect(wire.delivered.get(C)).toHaveLength(1);
    });

    it('should retry a lost SYN after the timeout', () => {
      const wire = new Wire();

      wire.filter = dropFirst((segment) => kindOf(segment) === SEGMENT_KIND.SYN);

      wire.send(makeMessage(1));
      expect(wire.delivered.get(B)).toEqual([]);

      wire.advance(TIMEOUT);

      expect(wire.sentOf(SEGMENT_KIND.SYN)).toHaveLength(2);
      expect(wire.delivered.get(B)).toHaveLength(1);
    });

    it('should recover from a lost SYN-ACK', () => {
      const wire = new Wire();

      wire.filter = dropFirst((segment) => kindOf(segment) === SEGMENT_KIND.SYN_ACK);

      wire.send(makeMessage(1));
      wire.advance(TIMEOUT);

      expect(wire.delivered.get(B)).toHaveLength(1);
    });

    it('should let the first data segment complete the handshake when the final ACK is lost', () => {
      const wire = new Wire();

      wire.filter = dropFirst(isAck);

      wire.send(makeMessage(1));

      expect(wire.delivered.get(B)).toHaveLength(1);
    });
  });

  describe('sending', () => {
    it('should split a message into ceil(length / MSS) contiguous data segments', () => {
      const wire = new Wire();

      wire.send(makeMessage(1));

      const data = wire.sentOf(SEGMENT_KIND.DATA);

      expect(data.map((segment) => segment.sequence)).toEqual([0, 100, 200]);
      expect(data.map((segment) => segment.data!.length)).toEqual([100, 100, 50]);
    });

    it('should fit a message of exactly one MSS into a single segment', () => {
      const wire = new Wire();

      wire.send(makeMessage(1, MSS));

      expect(wire.sentOf(SEGMENT_KIND.DATA)).toHaveLength(1);
    });

    it('should number the bytes of every message as one stream per connection', () => {
      const wire = new Wire();

      wire.send(makeMessage(1, MSS));
      wire.send(makeMessage(2, MSS));

      expect(wire.sentOf(SEGMENT_KIND.DATA).map((segment) => segment.sequence)).toEqual([0, MSS]);
    });

    it('should size data segments as header + payload', () => {
      const wire = new Wire();

      wire.send(makeMessage(1));

      const lengths = wire.sentOf(SEGMENT_KIND.DATA).map((segment) => segment.length);

      expect(lengths).toEqual([100, 100, 50].map((payload) => TCP_HEADER_LENGTH + payload));
    });

    it('should size control segments as a bare header', () => {
      const wire = new Wire();

      wire.send(makeMessage(1));

      const control = wire.sent.filter((segment) => !isData(segment));

      expect(TCP_HEADER_LENGTH).toBeGreaterThan(0);
      expect(control.length).toBeGreaterThan(0);

      for (const segment of control) {
        expect(segment.length).toBe(TCP_HEADER_LENGTH);
      }
    });

    it('should start a separate timer for every data segment', () => {
      const a = new TCP(CONFIG);
      const b = new TCP(CONFIG);

      const actions = connect(a, b, makeMessage(1));

      const timerIds = timerStarts(actions).map((timer) => timer.timerId);

      expect(timerIds).toHaveLength(3);
      expect(new Set(timerIds).size).toBe(3);
    });
  });

  describe('receiving', () => {
    it('should ACK every data segment, including the one that completes the message', () => {
      const wire = new Wire();

      wire.send(makeMessage(1));

      const dataAcks = wire.sentOf(SEGMENT_KIND.ACK).slice(1); // the first one closes the handshake

      expect(dataAcks.map((ack) => ack.acknowledgement)).toEqual([100, 200, 250]);
    });

    it('should deliver the whole message exactly once', () => {
      const wire = new Wire();

      wire.send(makeMessage(1));

      expect(wire.delivered.get(B)).toEqual([{
        id: 1,
        length: MESSAGE_LENGTH,
      }]);
    });

    it('should deliver once all segments are in, whatever the arrival order', () => {
      const wire = new Wire();

      wire.filter = (segment) => (isData(segment) ? 'hold' : 'deliver');

      wire.send(makeMessage(1));
      expect(wire.delivered.get(B)).toEqual([]);

      wire.filter = deliverAll;
      wire.releaseHeld((held) => held.toReversed());

      expect(wire.delivered.get(B)).toEqual([{
        id: 1,
        length: MESSAGE_LENGTH,
      }]);
    });

    it('should not deliver while a segment is missing', () => {
      const wire = new Wire();

      wire.filter = dropFirst((segment) => isData(segment) && segment.sequence === 100);

      wire.send(makeMessage(1));

      expect(wire.delivered.get(B)).toEqual([]);
    });

    it('should hold back a complete message behind an incomplete one', () => {
      const wire = new Wire();

      wire.filter = dropFirst((segment) => isData(segment) && segment.data!.id === 1);

      wire.send(makeMessage(1, MSS));
      wire.send(makeMessage(2, MSS));

      // message 2 arrived whole, but its bytes come after message 1's gap
      expect(wire.delivered.get(B)).toEqual([]);

      wire.advance(TIMEOUT);

      expect(wire.delivered.get(B)!.map((data) => data.id)).toEqual([1, 2]);
    });

    it('should keep ACKing the end of the in-order prefix past a gap', () => {
      const wire = new Wire();

      wire.filter = dropFirst((segment) => isData(segment) && segment.sequence === 100);

      wire.send(makeMessage(1));

      const dataAcks = wire.sentOf(SEGMENT_KIND.ACK).slice(1);

      expect(dataAcks.map((ack) => ack.acknowledgement)).toEqual([100, 100]);
    });

    it('should ACK a duplicate again without delivering it again', () => {
      const wire = new Wire();

      wire.send(makeMessage(1));

      const acksBefore = wire.sentOf(SEGMENT_KIND.ACK).length;
      const [first] = wire.sentOf(SEGMENT_KIND.DATA);

      wire.inject(first);

      expect(wire.sentOf(SEGMENT_KIND.ACK)).toHaveLength(acksBefore + 1);
      expect(wire.delivered.get(B)).toHaveLength(1);
    });

    it('should re-ACK a late duplicate with the full cumulative ACK', () => {
      const wire = new Wire();

      wire.send(makeMessage(1));

      const [first] = wire.sentOf(SEGMENT_KIND.DATA);

      wire.inject(first);

      expect(wire.sentOf(SEGMENT_KIND.ACK).at(-1)!.acknowledgement).toBe(MESSAGE_LENGTH);
    });

    it('should never ACK an ACK', () => {
      const wire = new Wire();

      wire.send(makeMessage(1));

      // handshake (3) + data (3) + one ACK per data segment (3)
      expect(wire.sent).toHaveLength(9);
    });
  });

  describe('acknowledgements', () => {
    it('should let one cumulative ACK cancel every timer it covers', () => {
      const wire = new Wire();

      wire.filter = (segment) => (isAck(segment) && segment.acknowledgement < MESSAGE_LENGTH ? 'drop' : 'deliver');

      wire.send(makeMessage(1));
      wire.filter = deliverAll;
      wire.advance(TIMEOUT);

      expect(wire.sentOf(SEGMENT_KIND.DATA)).toHaveLength(3);
      expect(wire.pendingTimers()).toBe(0);
    });

    it('should not cancel the timers of segments past a gap', () => {
      const wire = new Wire();

      wire.filter = dropFirst((segment) => isData(segment) && segment.sequence === 100);

      wire.send(makeMessage(1));
      wire.advance(TIMEOUT);

      const retransmitted = wire
        .sentOf(SEGMENT_KIND.DATA)
        .slice(3)
        .map((segment) => segment.sequence);

      expect(retransmitted).toContain(100);
      expect(retransmitted).not.toContain(0);
      expect(wire.delivered.get(B)).toHaveLength(1);
    });

    it('should only cancel the timers of the bytes an ACK covers', () => {
      const wire = new Wire();

      wire.filter = dropFirst((segment) => isData(segment) && segment.data!.id === 2);

      // message 1 is [0, 100) and gets ACK 100, which must not cover message 2 at [100, 200)
      wire.send(makeMessage(1, MSS));
      wire.send(makeMessage(2, MSS));
      wire.advance(TIMEOUT);

      expect(wire.delivered.get(B)!.map((data) => data.id)).toEqual([1, 2]);
    });

    it('should ignore a duplicate ACK', () => {
      const a = new TCP(CONFIG);
      const b = new TCP(CONFIG);

      const segments = sends(connect(a, b, makeMessage(1)));
      const acks = sends(receiveAll(b, segments)).filter(isAck);

      receiveAll(a, acks);

      expect(a.onReceive(acks.at(-1)!)).toEqual([]);
    });
  });

  describe('timeouts', () => {
    it('should retransmit the same segment and restart its timer', () => {
      const a = new TCP(CONFIG);
      const b = new TCP(CONFIG);

      const actions = connect(a, b, makeMessage(1));
      const data = sends(actions).filter(isData);

      const retransmissions = timerStarts(actions).map((timer) => a.onTimeout(timer.timerId));

      for (const retransmission of retransmissions) {
        expect(sends(retransmission)).toHaveLength(1);
        expect(timerStarts(retransmission)).toHaveLength(1);
      }

      const resent = retransmissions.flatMap(sends);

      expect(resent).toEqual(expect.arrayContaining(data));
      expect(resent).toHaveLength(data.length);
    });

    it('should do nothing for an unknown timer', () => {
      const tcp = new TCP(CONFIG);

      expect(tcp.onTimeout(42)).toEqual([]);
    });

    it('should do nothing for the timer of an acknowledged segment', () => {
      const a = new TCP(CONFIG);
      const b = new TCP(CONFIG);

      const actions = connect(a, b, makeMessage(1));
      const acks = sends(receiveAll(b, sends(actions))).filter(isAck);

      receiveAll(a, acks);

      for (const timer of timerStarts(actions)) {
        expect(a.onTimeout(timer.timerId)).toEqual([]);
      }
    });
  });

  describe('end to end', () => {
    it('should deliver without loss using exactly N data segments and N ACKs after setup', () => {
      const wire = new Wire();

      wire.send(makeMessage(1));

      expect(wire.delivered.get(B)).toHaveLength(1);
      expect(wire.sentOf(SEGMENT_KIND.DATA)).toHaveLength(3);
      expect(wire.sentOf(SEGMENT_KIND.ACK)).toHaveLength(1 + 3);
      expect(wire.pendingTimers()).toBe(0);
    });

    it('should recover a dropped data segment with a single retransmission', () => {
      const wire = new Wire();

      wire.filter = dropFirst((segment) => isData(segment) && segment.sequence === 200);

      wire.send(makeMessage(1));
      wire.advance(TIMEOUT);

      expect(wire.delivered.get(B)).toHaveLength(1);
      expect(wire.sentOf(SEGMENT_KIND.DATA)).toHaveLength(4);
      expect(wire.pendingTimers()).toBe(0);
    });

    it('should deliver exactly once and settle over a lossy line', () => {
      const wire = new Wire();
      let count = 0;

      wire.filter = () => (++count % 3 === 0 ? 'drop' : 'deliver');

      wire.send(makeMessage(1));
      wire.send(makeMessage(2));

      for (let round = 0; round < 50 && wire.pendingTimers() > 0; round++) {
        wire.advance(TIMEOUT);
      }

      expect(wire.delivered.get(B)!.map((data) => data.id).sort()).toEqual([1, 2]);
      expect(wire.pendingTimers()).toBe(0);
    });
  });
});
