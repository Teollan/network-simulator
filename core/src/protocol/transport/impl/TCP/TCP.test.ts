import { Random } from 'random';
import {
  describe,
  expect,
  it,
} from 'vitest';
import type { ApplicationData } from '@netsim/core/protocol/application/impl/SimulationApplicationProtocol/SimulationApplicationProtocol.data';
import type {
  Protocol,
  Service,
} from '@netsim/core/protocol/Protocol';
import { TCP } from '@netsim/core/protocol/transport/impl/TCP/TCP';
import { TCP_HEADER_LENGTH } from '@netsim/core/protocol/transport/impl/TCP/TCP.constants';
import type { TcpSegment } from '@netsim/core/protocol/transport/impl/TCP/TCP.segment';
import type {
  TcpLowerBoundary,
  TcpUpperBoundary,
} from '@netsim/core/protocol/transport/impl/TCP/TCP.services';
import {
  type RelativeSimulationEvent,
  SIMULATION_EVENT,
} from '@netsim/core/simulation/events/SimulationEvent';
import type { TimerEventData } from '@netsim/core/simulation/events/SimulationEvent.helpers';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';

// Spec for the TCP-like protocol:
// - a three-way handshake (SYN, SYN-ACK, ACK) per peer before any data, no teardown
// - every message is split into ceil(length / MSS) data segments, numbered as one byte stream per connection
// - the receiver ACKs every data segment cumulatively: the ACK carries
//   the end of the longest in-order prefix of the stream
// - messages are delivered in order, so a lost segment holds back every message behind it
// - every data segment has its own retransmission timer; an ACK cancels every timer it covers
// - at most `window` data segments are unacknowledged at once; the rest wait until ACKs free the window
//
// The tests drive real TCP instances against each other and only read what goes
// on the wire, so they don't depend on how the instances keep their state.

const MSS = 100; // bytes
const TIMEOUT = 50; // ms
const WINDOW = 3; // segments
const CONFIG = {
  mss: MSS,
  timeout: TIMEOUT,
  window: WINDOW,
};

const MESSAGE_LENGTH = 2.5 * MSS;
const LONG_MESSAGE_LENGTH = 5 * MSS;

// TCP only carries node references around, it never calls into them
const A = { id: 'A' } as unknown as StatefulNode;
const B = { id: 'B' } as unknown as StatefulNode;
const C = { id: 'C' } as unknown as StatefulNode;

// TCP only puts its neighbours into the events it returns, it never calls into them either
const APPLICATION = { id: 'application' } as unknown as Protocol<Service, TcpUpperBoundary>;
const NETWORK = { id: 'network' } as unknown as Protocol<TcpLowerBoundary, Service>;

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

function makeTcp(host = A): TCP {
  const tcp = new TCP(host, CONFIG);

  tcp.above = APPLICATION;
  tcp.below = NETWORK;

  return tcp;
}

function makeRequest(
  id: string,
  length = MESSAGE_LENGTH,
  destination = B,
): TcpUpperBoundary['request'] {
  return {
    data: {
      id,
      length,
    },
    context: {
      source: A,
      destination,
      length,
    },
  };
}

// the segments TCP asks the network layer to carry
function sends(events: RelativeSimulationEvent[]): TcpSegment[] {
  return events.flatMap((event) => (
    event.kind === SIMULATION_EVENT.REQUEST ? [event.data.request.data as TcpSegment] : []
  ));
}

function timerStarts(events: RelativeSimulationEvent[]): TimerEventData[] {
  return events.flatMap((event) => (event.kind === SIMULATION_EVENT.TIMER ? [event.data] : []));
}

function receive(tcp: TCP, segment: TcpSegment): RelativeSimulationEvent[] {
  return tcp.onIndication({
    data: segment,
    context: { previous: segment.source },
  });
}

function receiveAll(tcp: TCP, segments: TcpSegment[]): RelativeSimulationEvent[] {
  return segments.flatMap((segment) => receive(tcp, segment));
}

// Runs the handshake by hand: returns what A emits once B's SYN-ACK arrives
function connect(a: TCP, b: TCP, request: TcpUpperBoundary['request']): RelativeSimulationEvent[] {
  const [syn] = sends(a.onRequest(request));
  const [synAck] = sends(receive(b, syn));

  return receive(a, synAck);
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
  private readonly lengths = new Map<TcpSegment, number>();
  private timers: PendingTimer[] = [];
  private order = 0;

  constructor(nodes: StatefulNode[] = [A, B]) {
    for (const node of nodes) {
      this.hosts.set(node, makeTcp(node));
      this.delivered.set(node, []);
    }
  }

  send(request: TcpUpperBoundary['request']) {
    const { source } = request.context;

    this.apply(source, this.tcp(source).onRequest(request));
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
      this.apply(next.host, this.tcp(next.host).onTimer(next.timerId));
      this.flush();
    }

    this.now = until;
  }

  pendingTimers(): number {
    return this.timers.length;
  }

  lengthOf(segment: TcpSegment): number {
    return this.lengths.get(segment)!;
  }

  sentOf(kind: SegmentKind): TcpSegment[] {
    return this.sent.filter((segment) => kindOf(segment) === kind);
  }

  private tcp(node: StatefulNode): TCP {
    return this.hosts.get(node)!;
  }

  private apply(host: StatefulNode, events: RelativeSimulationEvent[]) {
    for (const event of events) {
      switch (event.kind) {
        case SIMULATION_EVENT.REQUEST: {
          const segment = event.data.request.data as TcpSegment;
          const { length } = event.data.request.context as TcpLowerBoundary['request']['context'];
          const verdict = this.filter(segment);

          this.sent.push(segment);
          this.lengths.set(segment, length);

          if (verdict === 'deliver') {
            this.inFlight.push(segment);
          } else if (verdict === 'hold') {
            this.held.push(segment);
          }

          break;
        }

        case SIMULATION_EVENT.INDICATION:
          this.delivered.get(host)!.push(event.data.indication.data as ApplicationData);
          break;

        case SIMULATION_EVENT.TIMER:
          this.timers.push({
            host,
            timerId: event.data.timerId,
            deadline: this.now + event.eta,
            order: this.order++,
          });
          break;

        case SIMULATION_EVENT.TIMER_CANCEL:
          this.timers = this.timers.filter((timer) => (
            timer.host !== host || timer.timerId !== event.data.timerId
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

      this.apply(segment.destination, receive(this.tcp(segment.destination), segment));
    }
  }
}

describe('TCP', () => {
  describe('handshake', () => {
    it('should open with a SYN and hold the data back', () => {
      const tcp = makeTcp();

      const actions = tcp.onRequest(makeRequest('A::1'));

      expect(sends(actions).map(kindOf)).toEqual([SEGMENT_KIND.SYN]);
      expect(timerStarts(actions)).toHaveLength(1);
    });

    it('should not open a second connection while the first is being set up', () => {
      const tcp = makeTcp();

      tcp.onRequest(makeRequest('A::1'));
      const actions = tcp.onRequest(makeRequest('A::2'));

      expect(sends(actions)).toEqual([]);
    });

    it('should release every message queued during setup once established', () => {
      const a = makeTcp();
      const b = makeTcp();

      // one segment each, so both fit into the window
      const [syn] = sends(a.onRequest(makeRequest('A::1', MSS)));

      a.onRequest(makeRequest('A::2', MSS));
      const [synAck] = sends(receive(b, syn));

      const data = sends(receive(a, synAck)).filter(isData);

      expect(new Set(data.map((segment) => segment.data!.id))).toEqual(new Set(['A::1', 'A::2']));
    });

    it('should cost exactly three control segments: SYN, SYN-ACK, ACK', () => {
      const wire = new Wire();

      wire.send(makeRequest('A::1'));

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

      wire.send(makeRequest('A::1'));

      const firstDataIndex = wire.sent.findIndex(isData);
      const synAckIndex = wire.sent.findIndex((segment) => kindOf(segment) === SEGMENT_KIND.SYN_ACK);

      expect(synAckIndex).toBeGreaterThanOrEqual(0);
      expect(firstDataIndex).toBeGreaterThan(synAckIndex);
    });

    it('should reuse the connection for later messages to the same peer', () => {
      const wire = new Wire();

      wire.send(makeRequest('A::1'));
      wire.send(makeRequest('A::2'));

      expect(wire.sentOf(SEGMENT_KIND.SYN)).toHaveLength(1);
      expect(wire.delivered.get(B)).toHaveLength(2);
    });

    it('should open a separate connection per peer', () => {
      const wire = new Wire([A, B, C]);

      wire.send(makeRequest('A::1', MESSAGE_LENGTH, B));
      wire.send(makeRequest('A::2', MESSAGE_LENGTH, C));

      expect(wire.sentOf(SEGMENT_KIND.SYN)).toHaveLength(2);
      expect(wire.delivered.get(B)).toHaveLength(1);
      expect(wire.delivered.get(C)).toHaveLength(1);
    });

    it('should retry a lost SYN after the timeout', () => {
      const wire = new Wire();

      wire.filter = dropFirst((segment) => kindOf(segment) === SEGMENT_KIND.SYN);

      wire.send(makeRequest('A::1'));
      expect(wire.delivered.get(B)).toEqual([]);

      wire.advance(TIMEOUT);

      expect(wire.sentOf(SEGMENT_KIND.SYN)).toHaveLength(2);
      expect(wire.delivered.get(B)).toHaveLength(1);
    });

    it('should recover from a lost SYN-ACK', () => {
      const wire = new Wire();

      wire.filter = dropFirst((segment) => kindOf(segment) === SEGMENT_KIND.SYN_ACK);

      wire.send(makeRequest('A::1'));
      wire.advance(TIMEOUT);

      expect(wire.delivered.get(B)).toHaveLength(1);
    });

    it('should let the first data segment complete the handshake when the final ACK is lost', () => {
      const wire = new Wire();

      wire.filter = dropFirst(isAck);

      wire.send(makeRequest('A::1'));

      expect(wire.delivered.get(B)).toHaveLength(1);
    });
  });

  describe('sending', () => {
    it('should split a message into ceil(length / MSS) contiguous data segments', () => {
      const wire = new Wire();

      wire.send(makeRequest('A::1'));

      const data = wire.sentOf(SEGMENT_KIND.DATA);

      expect(data.map((segment) => segment.sequence)).toEqual([0, 100, 200]);
      expect(data.map((segment) => segment.data!.length)).toEqual([100, 100, 50]);
    });

    it('should fit a message of exactly one MSS into a single segment', () => {
      const wire = new Wire();

      wire.send(makeRequest('A::1', MSS));

      expect(wire.sentOf(SEGMENT_KIND.DATA)).toHaveLength(1);
    });

    it('should number the bytes of every message as one stream per connection', () => {
      const wire = new Wire();

      wire.send(makeRequest('A::1', MSS));
      wire.send(makeRequest('A::2', MSS));

      expect(wire.sentOf(SEGMENT_KIND.DATA).map((segment) => segment.sequence)).toEqual([0, MSS]);
    });

    it('should size data segments as header + payload for the network layer', () => {
      const wire = new Wire();

      wire.send(makeRequest('A::1'));

      const lengths = wire.sentOf(SEGMENT_KIND.DATA).map((segment) => wire.lengthOf(segment));

      expect(lengths).toEqual([100, 100, 50].map((payload) => TCP_HEADER_LENGTH + payload));
    });

    it('should size control segments as a bare header for the network layer', () => {
      const wire = new Wire();

      wire.send(makeRequest('A::1'));

      const control = wire.sent.filter((segment) => !isData(segment));

      expect(TCP_HEADER_LENGTH).toBeGreaterThan(0);
      expect(control.length).toBeGreaterThan(0);

      for (const segment of control) {
        expect(wire.lengthOf(segment)).toBe(TCP_HEADER_LENGTH);
      }
    });

    it('should start a separate timer for every data segment', () => {
      const a = makeTcp();
      const b = makeTcp();

      const actions = connect(a, b, makeRequest('A::1'));

      const timerIds = timerStarts(actions).map((timer) => timer.timerId);

      expect(timerIds).toHaveLength(3);
      expect(new Set(timerIds).size).toBe(3);
    });
  });

  describe('receiving', () => {
    it('should ACK every data segment, including the one that completes the message', () => {
      const wire = new Wire();

      wire.send(makeRequest('A::1'));

      const dataAcks = wire.sentOf(SEGMENT_KIND.ACK).slice(1); // the first one closes the handshake

      expect(dataAcks.map((ack) => ack.acknowledgement)).toEqual([100, 200, 250]);
    });

    it('should deliver the whole message exactly once', () => {
      const wire = new Wire();

      wire.send(makeRequest('A::1'));

      expect(wire.delivered.get(B)).toEqual([{
        id: 'A::1',
        length: MESSAGE_LENGTH,
      }]);
    });

    it('should deliver once all segments are in, whatever the arrival order', () => {
      const wire = new Wire();

      wire.filter = (segment) => (isData(segment) ? 'hold' : 'deliver');

      wire.send(makeRequest('A::1'));
      expect(wire.delivered.get(B)).toEqual([]);

      wire.filter = deliverAll;
      wire.releaseHeld((held) => held.toReversed());

      expect(wire.delivered.get(B)).toEqual([{
        id: 'A::1',
        length: MESSAGE_LENGTH,
      }]);
    });

    it('should not deliver while a segment is missing', () => {
      const wire = new Wire();

      wire.filter = dropFirst((segment) => isData(segment) && segment.sequence === 100);

      wire.send(makeRequest('A::1'));

      expect(wire.delivered.get(B)).toEqual([]);
    });

    it('should hold back a complete message behind an incomplete one', () => {
      const wire = new Wire();

      wire.filter = dropFirst((segment) => isData(segment) && segment.data!.id === 'A::1');

      wire.send(makeRequest('A::1', MSS));
      wire.send(makeRequest('A::2', MSS));

      // message 2 arrived whole, but its bytes come after message 1's gap
      expect(wire.delivered.get(B)).toEqual([]);

      wire.advance(TIMEOUT);

      expect(wire.delivered.get(B)!.map((data) => data.id)).toEqual(['A::1', 'A::2']);
    });

    it('should keep ACKing the end of the in-order prefix past a gap', () => {
      const wire = new Wire();

      wire.filter = dropFirst((segment) => isData(segment) && segment.sequence === 100);

      wire.send(makeRequest('A::1'));

      const dataAcks = wire.sentOf(SEGMENT_KIND.ACK).slice(1);

      expect(dataAcks.map((ack) => ack.acknowledgement)).toEqual([100, 100]);
    });

    it('should ACK a duplicate again without delivering it again', () => {
      const wire = new Wire();

      wire.send(makeRequest('A::1'));

      const acksBefore = wire.sentOf(SEGMENT_KIND.ACK).length;
      const [first] = wire.sentOf(SEGMENT_KIND.DATA);

      wire.inject(first);

      expect(wire.sentOf(SEGMENT_KIND.ACK)).toHaveLength(acksBefore + 1);
      expect(wire.delivered.get(B)).toHaveLength(1);
    });

    it('should re-ACK a late duplicate with the full cumulative ACK', () => {
      const wire = new Wire();

      wire.send(makeRequest('A::1'));

      const [first] = wire.sentOf(SEGMENT_KIND.DATA);

      wire.inject(first);

      expect(wire.sentOf(SEGMENT_KIND.ACK).at(-1)!.acknowledgement).toBe(MESSAGE_LENGTH);
    });

    it('should never ACK an ACK', () => {
      const wire = new Wire();

      wire.send(makeRequest('A::1'));

      // handshake (3) + data (3) + one ACK per data segment (3)
      expect(wire.sent).toHaveLength(9);
    });
  });

  describe('acknowledgements', () => {
    it('should let one cumulative ACK cancel every timer it covers', () => {
      const wire = new Wire();

      wire.filter = (segment) => (isAck(segment) && segment.acknowledgement < MESSAGE_LENGTH ? 'drop' : 'deliver');

      wire.send(makeRequest('A::1'));
      wire.filter = deliverAll;
      wire.advance(TIMEOUT);

      expect(wire.sentOf(SEGMENT_KIND.DATA)).toHaveLength(3);
      expect(wire.pendingTimers()).toBe(0);
    });

    it('should not cancel the timers of segments past a gap', () => {
      const wire = new Wire();

      wire.filter = dropFirst((segment) => isData(segment) && segment.sequence === 100);

      wire.send(makeRequest('A::1'));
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

      wire.filter = dropFirst((segment) => isData(segment) && segment.data!.id === 'A::2');

      // message 1 is [0, 100) and gets ACK 100, which must not cover message 2 at [100, 200)
      wire.send(makeRequest('A::1', MSS));
      wire.send(makeRequest('A::2', MSS));
      wire.advance(TIMEOUT);

      expect(wire.delivered.get(B)!.map((data) => data.id)).toEqual(['A::1', 'A::2']);
    });

    it('should ignore a duplicate ACK', () => {
      const a = makeTcp();
      const b = makeTcp();

      const segments = sends(connect(a, b, makeRequest('A::1')));
      const acks = sends(receiveAll(b, segments)).filter(isAck);

      receiveAll(a, acks);

      expect(receive(a, acks.at(-1)!)).toEqual([]);
    });
  });

  describe('send window', () => {
    it('should send no more data segments than the window holds', () => {
      const a = makeTcp();
      const b = makeTcp();

      const data = sends(connect(a, b, makeRequest('A::1', LONG_MESSAGE_LENGTH))).filter(isData);

      expect(data.map((segment) => segment.sequence)).toEqual([0, 100, 200]);
    });

    it('should hold a later message back while the window is full', () => {
      const a = makeTcp();
      const b = makeTcp();

      connect(a, b, makeRequest('A::1'));

      expect(sends(a.onRequest(makeRequest('A::2')))).toEqual([]);
    });

    it('should send the next segment once an ACK frees a slot', () => {
      const a = makeTcp();
      const b = makeTcp();

      const [first] = sends(connect(a, b, makeRequest('A::1', LONG_MESSAGE_LENGTH))).filter(isData);
      const [ack] = sends(receive(b, first)).filter(isAck);

      expect(sends(receive(a, ack)).map((segment) => segment.sequence)).toEqual([300]);
    });

    it('should send as many segments as one cumulative ACK frees', () => {
      const a = makeTcp();
      const b = makeTcp();

      const data = sends(connect(a, b, makeRequest('A::1', LONG_MESSAGE_LENGTH))).filter(isData);
      const ack = sends(receiveAll(b, data.slice(0, 2))).filter(isAck).at(-1)!;

      expect(ack.acknowledgement).toBe(200);
      expect(sends(receive(a, ack)).map((segment) => segment.sequence)).toEqual([300, 400]);
    });

    it('should not open the window for a retransmission', () => {
      const a = makeTcp();
      const b = makeTcp();

      const actions = connect(a, b, makeRequest('A::1', LONG_MESSAGE_LENGTH));
      const [timer] = timerStarts(actions);

      expect(sends(a.onTimer(timer.timerId)).map((segment) => segment.sequence)).toEqual([0]);
    });

    it('should deliver a message longer than the window, each segment sent once', () => {
      const wire = new Wire();

      wire.send(makeRequest('A::1', LONG_MESSAGE_LENGTH));

      expect(wire.delivered.get(B)!.map((data) => data.length)).toEqual([LONG_MESSAGE_LENGTH]);
      expect(wire.sentOf(SEGMENT_KIND.DATA)).toHaveLength(5);
      expect(wire.pendingTimers()).toBe(0);
    });

    // losses are random: a fixed pattern like every third segment can lock onto the retransmissions
    // that time out together and drop the same segment in every round
    it('should drain the window over a lossy line', () => {
      const wire = new Wire();
      const random = new Random('tcp/lossy-window');

      wire.filter = () => (random.float(0, 1) < 1 / 3 ? 'drop' : 'deliver');

      wire.send(makeRequest('A::1', LONG_MESSAGE_LENGTH));
      wire.send(makeRequest('A::2', LONG_MESSAGE_LENGTH));

      for (let round = 0; round < 50 && wire.pendingTimers() > 0; round++) {
        wire.advance(TIMEOUT);
      }

      expect(wire.delivered.get(B)!.map((data) => data.id)).toEqual(['A::1', 'A::2']);
      expect(wire.pendingTimers()).toBe(0);
    });
  });

  describe('timeouts', () => {
    it('should retransmit the same segment and restart its timer', () => {
      const a = makeTcp();
      const b = makeTcp();

      const actions = connect(a, b, makeRequest('A::1'));
      const data = sends(actions).filter(isData);

      const retransmissions = timerStarts(actions).map((timer) => a.onTimer(timer.timerId));

      for (const retransmission of retransmissions) {
        expect(sends(retransmission)).toHaveLength(1);
        expect(timerStarts(retransmission)).toHaveLength(1);
      }

      const resent = retransmissions.flatMap(sends);

      expect(resent).toEqual(expect.arrayContaining(data));
      expect(resent).toHaveLength(data.length);
    });

    it('should do nothing for an unknown timer', () => {
      const tcp = makeTcp();

      expect(tcp.onTimer(42)).toEqual([]);
    });

    it('should do nothing for the timer of an acknowledged segment', () => {
      const a = makeTcp();
      const b = makeTcp();

      const actions = connect(a, b, makeRequest('A::1'));
      const acks = sends(receiveAll(b, sends(actions))).filter(isAck);

      receiveAll(a, acks);

      for (const timer of timerStarts(actions)) {
        expect(a.onTimer(timer.timerId)).toEqual([]);
      }
    });
  });

  describe('boundaries', () => {
    it('should ask the network layer to carry every segment, addressed and sized like the segment', () => {
      const a = makeTcp();

      const events = a.onRequest(makeRequest('A::1'));
      const [syn] = sends(events);

      expect(events.filter((event) => event.kind === SIMULATION_EVENT.REQUEST)).toEqual([{
        kind: SIMULATION_EVENT.REQUEST,
        data: expect.objectContaining({
          protocol: NETWORK,
          request: {
            data: syn,
            context: {
              source: A,
              destination: B,
              length: TCP_HEADER_LENGTH,
            },
          },
        }),
        eta: 0,
      }]);
    });

    it('should hand a delivered message to the application with the context of the segment that completed it', () => {
      const a = makeTcp();
      const b = makeTcp();

      // the lone data segment also completes B's half of the handshake
      const [segment] = sends(connect(a, b, makeRequest('A::1', MSS))).filter(isData);

      const events = b.onIndication({
        data: segment,
        context: { previous: C },
      });

      expect(events.filter((event) => event.kind === SIMULATION_EVENT.INDICATION)).toEqual([{
        kind: SIMULATION_EVENT.INDICATION,
        data: expect.objectContaining({
          protocol: APPLICATION,
          indication: {
            data: {
              id: 'A::1',
              length: MSS,
            },
            context: { previous: C },
          },
        }),
        eta: 0,
      }]);
    });

    it('should set its retransmission timers on itself, due one timeout later', () => {
      const a = makeTcp();

      const events = a.onRequest(makeRequest('A::1'));

      expect(events.filter((event) => event.kind === SIMULATION_EVENT.TIMER)).toEqual([{
        kind: SIMULATION_EVENT.TIMER,
        data: {
          protocol: a,
          timerId: expect.any(Number),
        },
        eta: TIMEOUT,
      }]);
    });

    it('should cancel a timer it no longer needs on itself, right away', () => {
      const a = makeTcp();
      const b = makeTcp();

      const opening = a.onRequest(makeRequest('A::1'));
      const [synTimer] = timerStarts(opening);
      const [synAck] = sends(receive(b, sends(opening)[0]));

      // the SYN-ACK settles the SYN
      const events = receive(a, synAck);

      expect(events.filter((event) => event.kind === SIMULATION_EVENT.TIMER_CANCEL)).toEqual([{
        kind: SIMULATION_EVENT.TIMER_CANCEL,
        data: synTimer,
        eta: 0,
      }]);
    });

    it('should refuse to send without a network layer below', () => {
      const tcp = new TCP(A, CONFIG);

      expect(() => tcp.onRequest(makeRequest('A::1'))).toThrow();
    });

    it('should refuse to deliver without an application above', () => {
      const a = makeTcp();
      const b = makeTcp();

      const data = sends(connect(a, b, makeRequest('A::1', MSS))).filter(isData);

      b.above = null;

      expect(() => receiveAll(b, data)).toThrow();
    });
  });

  describe('end to end', () => {
    it('should deliver without loss using exactly N data segments and N ACKs after setup', () => {
      const wire = new Wire();

      wire.send(makeRequest('A::1'));

      expect(wire.delivered.get(B)).toHaveLength(1);
      expect(wire.sentOf(SEGMENT_KIND.DATA)).toHaveLength(3);
      expect(wire.sentOf(SEGMENT_KIND.ACK)).toHaveLength(1 + 3);
      expect(wire.pendingTimers()).toBe(0);
    });

    it('should recover a dropped data segment with a single retransmission', () => {
      const wire = new Wire();

      wire.filter = dropFirst((segment) => isData(segment) && segment.sequence === 200);

      wire.send(makeRequest('A::1'));
      wire.advance(TIMEOUT);

      expect(wire.delivered.get(B)).toHaveLength(1);
      expect(wire.sentOf(SEGMENT_KIND.DATA)).toHaveLength(4);
      expect(wire.pendingTimers()).toBe(0);
    });

    it('should deliver exactly once and settle over a lossy line', () => {
      const wire = new Wire();
      let count = 0;

      wire.filter = () => (++count % 3 === 0 ? 'drop' : 'deliver');

      wire.send(makeRequest('A::1'));
      wire.send(makeRequest('A::2'));

      for (let round = 0; round < 50 && wire.pendingTimers() > 0; round++) {
        wire.advance(TIMEOUT);
      }

      expect(wire.delivered.get(B)!.map((data) => data.id).sort()).toEqual(['A::1', 'A::2']);
      expect(wire.pendingTimers()).toBe(0);
    });
  });
});
