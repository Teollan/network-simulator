import {
  describe,
  expect,
  it,
} from 'vitest';
import { Topology } from '@netsim/core/network/Topology';
import {
  LINK_MEDIUM,
  LINK_TYPE,
  type LinkMedium,
  type LinkType,
} from '@netsim/core/network/Link';
import { NODE_TYPE } from '@netsim/core/network/node/Node.constants';
import { makeProtocolStack } from '@netsim/core/protocol/makeProtocolStack';
import {
  makeRecordedSimulation,
  type RecordedRun,
} from '@netsim/core/testing/makeRecordedSimulation';
import {
  STACK,
  type StackKind,
} from '@netsim/core/protocol/ProtocolStack.constants';
import type { SimulationApplicationLowerBoundary } from '@netsim/core/protocol/application/impl/SimulationApplicationProtocol/SimulationApplicationProtocol.services';
import type { Ethernet2Frame } from '@netsim/core/protocol/data-link/impl/Ethernet2/Ethernet2.frame';
import { getEthernet2FrameLength } from '@netsim/core/protocol/data-link/impl/Ethernet2/Ethernet2.helpers';
import {
  LAYER,
  type Layer,
} from '@netsim/core/protocol/Layer';
import { IPV4_HEADER_LENGTH } from '@netsim/core/protocol/network/impl/IPv4/IPv4.constants';
import type { IPv4Packet } from '@netsim/core/protocol/network/impl/IPv4/IPv4.packet';
import type { Transmission as LineTransmission } from '@netsim/core/protocol/physical/impl/SimulationPhysicalProtocol/SimulationPhysicalProtocol.transmission';
import { UDP_HEADER_LENGTH } from '@netsim/core/protocol/transport/impl/UDP/UDP.constants';
import { LocalAdaptiveRP } from '@netsim/core/routing/LocalAdaptiveRP/LocalAdaptiveRP';
import type { RoutingPolicy } from '@netsim/core/routing/RoutingPolicy';
import type { SimulationConfig } from '@netsim/core/simulation/Simulation';
import {
  PACKET_DROP_REASON,
  SIMULATION_EVENT,
  type SimulationEvent,
} from '@netsim/core/simulation/events/SimulationEvent';
import {
  BANDWIDTH_FACTOR,
  ROUTING_DELAY,
  TURNAROUND_DELAY,
} from '@netsim/core/simulation/simulation.constants';
import { getPropagationDelay } from '@netsim/core/simulation/simulation.helpers';
import { makeRoutingTableUpdateEvent } from '@netsim/core/simulation/events/SimulationEvent.helpers';
import type { TrafficGeneratorConfig } from '@netsim/core/traffic/generator/generator.typedefs';

const MTU = 128; // bytes
const TTL = 10; // hops

// small enough for a single UDP datagram, so every message is exactly one packet
const MESSAGE_SIZE = 32;
const PACKET_SIZE = IPV4_HEADER_LENGTH + UDP_HEADER_LENGTH + MESSAGE_SIZE;

// UDP never splits, so a side sends several messages to put several frames on the line
const MESSAGES_PER_SIDE = 3;

const SEED = 1;

// MESSAGES_PER_SIDE messages at t = 0, from source to destination
const messages = (sourceId: number, destinationId: number): TrafficGeneratorConfig => ({
  kind: 'scripted',
  id: sourceId,
  sourceId,
  transmissions: Array.from({ length: MESSAGES_PER_SIDE }, () => ({
    time: 0,
    destinationId,
    size: MESSAGE_SIZE,
  })),
});

type TestSimulationConfig = Pick<SimulationConfig, 'traffic'> & {
  network: Topology;
  stack?: StackKind;
  routing: RoutingPolicy;
  seed?: number;
  ttl?: number;
};

// a UDP over IPv4 stack over the given routing
const makeSimulation = ({ seed = SEED, ttl = TTL, stack = STACK.UDP_IPV4, network, routing, traffic }: TestSimulationConfig) => (
  makeRecordedSimulation({
    seed,
    topology: {
      nodes: network.getNodes(),
      links: network.getLinks(),
    },
    stack: makeProtocolStack({
      stack,
      mtu: MTU,
      ttl,
    }),
    routing,
    traffic,
  })
);

// deterministic stub, so routing randomness can't leak into simulation tests:
// forward straight to the destination if it is adjacent, otherwise give up
const directRouting: RoutingPolicy = {
  route: ({ host: thisNode, destination }) => (
    thisNode.getAdjacentNodes().filter((node) => node === destination)
  ),
};

const runExchange = (linkType: LinkType) => {
  const network = new Topology();
  const region = network.createRegion({ label: 'R' });

  const [a, b] = network.createManyNodes([
    {
      label: 'A',
      regionId: region.id,
      type: NODE_TYPE.WORKSTATION,
    },
    {
      label: 'B',
      regionId: region.id,
      type: NODE_TYPE.WORKSTATION,
    },
  ]);

  network.createManyLinks([
    {
      sourceId: a.id,
      targetId: b.id,
      type: linkType,
    },
  ]);

  const simulation = makeSimulation({
    network,
    routing: directRouting,
    traffic: {
      generators: [
        messages(a.id, b.id),
        messages(b.id, a.id),
      ],
    },
  });

  return simulation.run();
};

const ofKind = <K extends SimulationEvent['kind']>(trace: readonly SimulationEvent[], kind: K) => (
  trace.filter((event): event is Extract<SimulationEvent, { kind: K }> => event.kind === kind)
);

const requestsTo = (trace: readonly SimulationEvent[], layer: Layer) => (
  ofKind(trace, SIMULATION_EVENT.REQUEST).filter(({ data }) => data.protocol.layer === layer)
);

const indicationsTo = (trace: readonly SimulationEvent[], layer: Layer) => (
  ofKind(trace, SIMULATION_EVENT.INDICATION).filter(({ data }) => data.protocol.layer === layer)
);

// messages the applications handed down to their transport
const sentMessages = (trace: readonly SimulationEvent[]) => (
  requestsTo(trace, LAYER.TRANSPORT).map(({ time, data }) => ({
    time,
    ...(data.request as SimulationApplicationLowerBoundary['request']),
  }))
);

// messages that reached an application, and where
const receivedMessages = (run: RecordedRun) => (
  indicationsTo(run.trace, LAYER.APPLICATION).map(({ time, data }) => ({
    time,
    host: data.protocol.host,
    message: (data.indication as SimulationApplicationLowerBoundary['indication']).data,
  }))
);

// packets IPv4 handed up to the transport, which it only does at their destination
const deliveredPackets = (run: RecordedRun) => (
  indicationsTo(run.trace, LAYER.TRANSPORT).map(({ time, data }) => ({
    time,
    host: data.protocol.host,
  }))
);

const drops = (run: RecordedRun) => (
  ofKind(run.trace, SIMULATION_EVENT.DROP).map(({ data }) => ({
    reason: data.reason,
    host: data.protocol.host,
  }))
);

// only TCP sets timers at the transport layer, and only to retransmit
const retransmissionTimers = (trace: readonly SimulationEvent[]) => (
  ofKind(trace, SIMULATION_EVENT.TIMER).filter(({ data }) => data.protocol.layer === LAYER.TRANSPORT)
);

const packetOf = ({ frame }: LineTransmission) => (frame as Ethernet2Frame<IPv4Packet>).data;

interface Transmission {
  direction: string;
  packetId: number;
  start: number;
  end: number;
}

type FrameEventKind =
  | typeof SIMULATION_EVENT.PHYSICAL_TX_START
  | typeof SIMULATION_EVENT.PHYSICAL_TX_END
  | typeof SIMULATION_EVENT.PHYSICAL_RX_END;

const IN_FLIGHT: [FrameEventKind, FrameEventKind] = [
  SIMULATION_EVENT.PHYSICAL_TX_START,
  SIMULATION_EVENT.PHYSICAL_RX_END,
];

const ON_THE_WIRE: [FrameEventKind, FrameEventKind] = [
  SIMULATION_EVENT.PHYSICAL_TX_START,
  SIMULATION_EVENT.PHYSICAL_TX_END,
];

const getTransmissions = (
  trace: SimulationEvent[],
  [startKind, endKind] = IN_FLIGHT,
): Transmission[] => {
  const received = ofKind(trace, endKind);

  return ofKind(trace, startKind).map(({ data, time }) => {
    const { transmission } = data;
    const arrival = received.find((event) => event.data.transmission === transmission);

    if (!arrival) {
      throw Error(`Frame with packet #${packetOf(transmission).id} has no ${endKind} event!`);
    }

    return {
      direction: `${transmission.source.label}->${transmission.destination.label}`,
      packetId: packetOf(transmission).id,
      start: time,
      end: arrival.time,
    };
  });
};

const overlaps = (x: Transmission, y: Transmission) => x.start < y.end && y.start < x.end;

describe('Simulation: A <-> B exchange', () => {
  describe.each([LINK_TYPE.FULL_DUPLEX, LINK_TYPE.HALF_DUPLEX])('over a %s link', (linkType) => {
    it('should run to completion without errors', () => {
      expect(() => runExchange(linkType)).not.toThrow();
      expect(runExchange(linkType).pendingEventCount).toBe(0);
    });

    it('should deliver every message at its destination', () => {
      const run = runExchange(linkType);

      const sent = sentMessages(run.trace).map(({ data, context }) => `${data.id}@${context.destination.label}`);
      const received = receivedMessages(run).map(({ message, host }) => `${message.id}@${host.label}`);

      expect(sent).toHaveLength(2 * MESSAGES_PER_SIDE);
      expect(received.sort()).toEqual(sent.sort());
    });

    it('should deliver every packet without drops', () => {
      const run = runExchange(linkType);

      expect(deliveredPackets(run)).toHaveLength(2 * MESSAGES_PER_SIDE);
      expect(drops(run)).toHaveLength(0);
    });

    it('should transmit frames in FIFO order per direction', () => {
      const transmissions = getTransmissions(runExchange(linkType).trace);

      for (const direction of ['A->B', 'B->A']) {
        const ids = transmissions
          .filter((transmission) => transmission.direction === direction)
          .map(({ packetId }) => packetId);

        expect(ids).toEqual([...ids].sort((x, y) => x - y));
      }
    });

    it('should never transmit two frames at once in the same direction', () => {
      const transmissions = getTransmissions(runExchange(linkType).trace, ON_THE_WIRE);

      for (const x of transmissions) {
        for (const y of transmissions) {
          if (x !== y && x.direction === y.direction) {
            expect(overlaps(x, y)).toBe(false);
          }
        }
      }
    });
  });

  describe('over a full-duplex link', () => {
    it('should transmit in both directions at the same time', () => {
      const transmissions = getTransmissions(runExchange(LINK_TYPE.FULL_DUPLEX).trace);

      const forward = transmissions.filter(({ direction }) => direction === 'A->B');
      const backward = transmissions.filter(({ direction }) => direction === 'B->A');

      expect(forward.some((x) => backward.some((y) => overlaps(x, y)))).toBe(true);
    });
  });

  describe('over a half-duplex link', () => {
    it('should never transmit in both directions at the same time', () => {
      const transmissions = getTransmissions(runExchange(LINK_TYPE.HALF_DUPLEX).trace);

      for (const x of transmissions) {
        for (const y of transmissions) {
          if (x !== y) {
            expect(overlaps(x, y)).toBe(false);
          }
        }
      }
    });

    it('should alternate directions while both sides have frames queued', () => {
      const directions = getTransmissions(runExchange(LINK_TYPE.HALF_DUPLEX).trace)
        .sort((x, y) => x.start - y.start)
        .map(({ direction }) => direction);

      expect(directions).toEqual(['A->B', 'B->A', 'A->B', 'B->A', 'A->B', 'B->A']);
    });

    it('should take longer than the same exchange over a full-duplex link', () => {
      const halfDuplex = runExchange(LINK_TYPE.HALF_DUPLEX);
      const fullDuplex = runExchange(LINK_TYPE.FULL_DUPLEX);

      expect(halfDuplex.time).toBeGreaterThan(fullDuplex.time);
    });
  });
});

describe('Simulation: buffer overflow', () => {
  // A -> B only, with a single-frame output queue at A: all packets reach A's interface at the same time,
  // the first one goes straight onto the idle line and the second fills the queue, so the rest overflow
  const runOverflow = () => {
    const network = new Topology();
    const region = network.createRegion({ label: 'R' });

    const [a, b] = network.createManyNodes([
      {
        label: 'A',
        regionId: region.id,
        type: NODE_TYPE.WORKSTATION,
        bufferSize: { default: 1 },
      },
      {
        label: 'B',
        regionId: region.id,
        type: NODE_TYPE.WORKSTATION,
      },
    ]);

    network.createManyLinks([
      {
        sourceId: a.id,
        targetId: b.id,
      },
    ]);

    const simulation = makeSimulation({
      network,
      routing: directRouting,
      traffic: {
        generators: [
          messages(a.id, b.id),
        ],
      },
    });

    return simulation.run();
  };

  it('should drop packets that do not fit into the output queue instead of throwing', () => {
    expect(() => runOverflow()).not.toThrow();
    expect(runOverflow().pendingEventCount).toBe(0);
  });

  it('should drop the overflowing packets at the source with BUFFER_OVERFLOW', () => {
    const dropped = drops(runOverflow());

    expect(dropped).toHaveLength(MESSAGES_PER_SIDE - 2);

    for (const { reason, host } of dropped) {
      expect(reason).toBe(PACKET_DROP_REASON.BUFFER_OVERFLOW);
      expect(host.label).toBe('A');
    }
  });

  it('should account for every packet as either delivered or dropped', () => {
    const run = runOverflow();

    expect(deliveredPackets(run)).toHaveLength(2);
    expect(deliveredPackets(run).length + drops(run).length).toBe(MESSAGES_PER_SIDE);
  });

  it('should deliver only the messages whose packet made it', () => {
    expect(receivedMessages(runOverflow())).toHaveLength(2);
  });
});

describe('Simulation: hop limit', () => {
  // static next hops for the A -> B -> C chain, so the test doesn't depend on a real routing policy
  const NEXT_HOP_BY_LABEL: Record<string, string> = {
    A: 'B',
    B: 'C',
  };

  const chainRouting: RoutingPolicy = {
    route: ({ host: thisNode }) => (
      thisNode.getAdjacentNodes().filter((node) => node.label === NEXT_HOP_BY_LABEL[thisNode.label])
    ),
  };

  // A -> B -> C, with B as a transit router two hops away from the destination
  const runChain = (ttl: number) => {
    const network = new Topology();
    const region = network.createRegion({ label: 'R' });

    const [a, b, c] = network.createManyNodes([
      {
        label: 'A',
        regionId: region.id,
        type: NODE_TYPE.WORKSTATION,
      },
      {
        label: 'B',
        regionId: region.id,
        type: NODE_TYPE.ROUTER,
      },
      {
        label: 'C',
        regionId: region.id,
        type: NODE_TYPE.WORKSTATION,
      },
    ]);

    network.createManyLinks([
      {
        sourceId: a.id,
        targetId: b.id,
      },
      {
        sourceId: b.id,
        targetId: c.id,
      },
    ]);

    const simulation = makeSimulation({
      ttl,
      network,
      routing: chainRouting,
      traffic: {
        generators: [
          messages(a.id, c.id),
        ],
      },
    });

    return simulation.run();
  };

  it('should drop every packet at the transit router when TTL is 1', () => {
    const run = runChain(1);
    const dropped = drops(run);

    expect(run.pendingEventCount).toBe(0);
    expect(dropped).toHaveLength(MESSAGES_PER_SIDE);

    for (const { reason, host } of dropped) {
      expect(reason).toBe(PACKET_DROP_REASON.HOP_LIMIT);
      expect(host.label).toBe('B');
    }
  });

  it('should never forward a packet past the transit router when TTL is 1', () => {
    const run = runChain(1);

    const reachedC = indicationsTo(run.trace, LAYER.NETWORK).filter(({ data }) => (
      data.protocol.host.label === 'C'
    ));

    expect(reachedC).toHaveLength(0);
    expect(receivedMessages(run)).toHaveLength(0);
  });

  it('should deliver the messages when TTL covers both hops', () => {
    const run = runChain(2);

    expect(drops(run)).toHaveLength(0);
    expect(receivedMessages(run).map(({ host }) => host.label)).toEqual(Array(MESSAGES_PER_SIDE).fill('C'));
  });
});

describe('Simulation: periodic traffic', () => {
  const PERIOD = 5;
  const RUN_UNTIL = 12;

  // A sends to B every PERIOD from t = 0, so the run sees sends at 0, 5 and 10
  const runPeriodic = () => {
    const network = new Topology();
    const region = network.createRegion({ label: 'R' });

    const [a, b] = network.createManyNodes([
      {
        label: 'A',
        regionId: region.id,
        type: NODE_TYPE.WORKSTATION,
      },
      {
        label: 'B',
        regionId: region.id,
        type: NODE_TYPE.WORKSTATION,
      },
    ]);

    network.createManyLinks([
      {
        sourceId: a.id,
        targetId: b.id,
      },
    ]);

    const simulation = makeSimulation({
      network,
      routing: directRouting,
      traffic: {
        generators: [{
          kind: 'periodic',
          id: 1,
          sourceId: a.id,
          period: PERIOD,
          phase: 0,
          destination: {
            kind: 'constant',
            destinationId: b.id,
          },
          size: {
            kind: 'constant',
            size: MESSAGE_SIZE,
          },
        }],
      },
    });

    return simulation.run(RUN_UNTIL);
  };

  it('should send a message every period up to the run limit', () => {
    const sent = sentMessages(runPeriodic().trace);

    expect(sent.map(({ time }) => time)).toEqual([0, 5, 10]);
  });

  it('should give every generated message a fresh id, named after its source', () => {
    const sent = sentMessages(runPeriodic().trace);

    expect(sent.map(({ data }) => data.id)).toEqual(['1::1', '1::2', '1::3']);
  });

  it('should send every message from the generator source to its destination', () => {
    const sent = sentMessages(runPeriodic().trace);

    for (const { data, context } of sent) {
      expect(context.source.label).toBe('A');
      expect(context.destination.label).toBe('B');
      expect(data.length).toBe(MESSAGE_SIZE);
    }
  });

  it('should keep exactly one send pending past the run limit', () => {
    const pendingSends = ofKind(runPeriodic().pendingEvents, SIMULATION_EVENT.TIMER).filter(({ data }) => (
      data.protocol.layer === LAYER.APPLICATION
    ));

    expect(pendingSends.map(({ time }) => time)).toEqual([15]);
  });
});

describe('Simulation: poisson traffic', () => {
  const RATE = 0.05;
  const RUN_UNTIL = 20_000;
  // ~1000 arrivals: the sample mean is within ~3 standard errors of the expected one
  const TOLERANCE = 0.1;

  // A sends to B or C, picked uniformly, at Poisson arrivals with RATE
  const runPoisson = (seed = SEED) => {
    const network = new Topology();
    const region = network.createRegion({ label: 'R' });

    const [a, b, c] = network.createManyNodes([
      {
        label: 'A',
        regionId: region.id,
        type: NODE_TYPE.WORKSTATION,
      },
      {
        label: 'B',
        regionId: region.id,
        type: NODE_TYPE.WORKSTATION,
      },
      {
        label: 'C',
        regionId: region.id,
        type: NODE_TYPE.WORKSTATION,
      },
    ]);

    network.createManyLinks([
      {
        sourceId: a.id,
        targetId: b.id,
      },
      {
        sourceId: a.id,
        targetId: c.id,
      },
    ]);

    const simulation = makeSimulation({
      seed,
      network,
      routing: directRouting,
      traffic: {
        generators: [{
          kind: 'poisson',
          id: 1,
          sourceId: a.id,
          rate: RATE,
          destination: { kind: 'uniform' },
          size: {
            kind: 'constant',
            size: MESSAGE_SIZE,
          },
        }],
      },
    });

    return simulation.run(RUN_UNTIL);
  };

  const sendTimes = (simulation: RecordedRun) => sentMessages(simulation.trace).map(({ time }) => time);

  it('should produce the same arrivals for the same seed', () => {
    expect(sendTimes(runPoisson())).toEqual(sendTimes(runPoisson()));
  });

  it('should produce different arrivals for a different seed', () => {
    expect(sendTimes(runPoisson(SEED + 1))).not.toEqual(sendTimes(runPoisson()));
  });

  it('should send the first message after t = 0', () => {
    expect(sendTimes(runPoisson())[0]).toBeGreaterThan(0);
  });

  it('should send about RATE * RUN_UNTIL messages', () => {
    const expected = RATE * RUN_UNTIL;

    expect(Math.abs(sendTimes(runPoisson()).length - expected)).toBeLessThan(expected * TOLERANCE);
  });

  it('should space arrivals by about 1 / RATE on average', () => {
    const times = sendTimes(runPoisson());
    const gaps = times.slice(1).map((time, idx) => time - times[idx]);
    const meanGap = gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length;

    expect(Math.abs(meanGap - 1 / RATE)).toBeLessThan(TOLERANCE / RATE);
  });

  it('should pick destinations uniformly among the other workstations, never the source', () => {
    const sent = sentMessages(runPoisson().trace);
    const toB = sent.filter(({ context }) => context.destination.label === 'B').length;
    const toC = sent.filter(({ context }) => context.destination.label === 'C').length;

    expect(sent.some(({ context }) => context.destination === context.source)).toBe(false);
    expect(toB + toC).toBe(sent.length);
    expect(Math.abs(toB - toC)).toBeLessThan(sent.length * TOLERANCE);
  });
});

describe('Simulation: link timing', () => {
  const WEIGHT = 5;

  // every test message is one packet of the same size, sent in one Ethernet II frame
  const TRANSMISSION_TIME = (getEthernet2FrameLength(PACKET_SIZE) * 8 * WEIGHT) / BANDWIDTH_FACTOR;

  const propagationDelayOver = (medium: LinkMedium) => getPropagationDelay({
    weight: WEIGHT,
    medium,
  });

  interface LinkOptions {
    type?: LinkType;
    medium?: LinkMedium;
    isExchange?: boolean; // A -> B only, or both ways at once
  }

  const runLink = ({
    type = LINK_TYPE.FULL_DUPLEX,
    medium = LINK_MEDIUM.GROUND,
    isExchange = false,
  }: LinkOptions = {}) => {
    const network = new Topology();
    const region = network.createRegion({ label: 'R' });

    const [a, b] = network.createManyNodes([
      {
        label: 'A',
        regionId: region.id,
        type: NODE_TYPE.WORKSTATION,
      },
      {
        label: 'B',
        regionId: region.id,
        type: NODE_TYPE.WORKSTATION,
      },
    ]);

    network.createManyLinks([
      {
        sourceId: a.id,
        targetId: b.id,
        type,
        medium,
        weight: WEIGHT,
        bitErrorRate: 0,
      },
    ]);

    const simulation = makeSimulation({
      network,
      routing: directRouting,
      traffic: {
        generators: isExchange
          ? [messages(a.id, b.id), messages(b.id, a.id)]
          : [messages(a.id, b.id)],
      },
    });

    return simulation.run();
  };

  interface FrameTiming {
    direction: string;
    txStart: number;
    txEnd: number;
    rxEnd: number;
  }

  // physical-layer milestones of every frame, in transmission order
  const getFrameTimings = (trace: SimulationEvent[]): FrameTiming[] => {
    const timeByFrame = (kind: typeof SIMULATION_EVENT.PHYSICAL_TX_END | typeof SIMULATION_EVENT.PHYSICAL_RX_END) => (
      new Map<LineTransmission, number>(ofKind(trace, kind).map((event) => [event.data.transmission, event.time]))
    );

    const txEndByFrame = timeByFrame(SIMULATION_EVENT.PHYSICAL_TX_END);
    const rxEndByFrame = timeByFrame(SIMULATION_EVENT.PHYSICAL_RX_END);

    return ofKind(trace, SIMULATION_EVENT.PHYSICAL_TX_START)
      .map(({ data, time }) => ({
        direction: `${data.transmission.source.label}->${data.transmission.destination.label}`,
        txStart: time,
        txEnd: txEndByFrame.get(data.transmission)!,
        rxEnd: rxEndByFrame.get(data.transmission)!,
      }))
      .sort((x, y) => x.txStart - y.txStart);
  };

  describe.each([LINK_MEDIUM.GROUND, LINK_MEDIUM.SATELLITE])('over a %s link', (medium) => {
    it('should take bits * weight / K to transmit a frame', () => {
      const timings = getFrameTimings(runLink({ medium }).trace);

      expect(timings).toHaveLength(MESSAGES_PER_SIDE);

      for (const { txStart, txEnd } of timings) {
        expect(txEnd - txStart).toBeCloseTo(TRANSMISSION_TIME);
      }
    });

    it('should deliver a frame one propagation delay after it is transmitted', () => {
      const timings = getFrameTimings(runLink({ medium }).trace);

      expect(timings).toHaveLength(MESSAGES_PER_SIDE);

      for (const { txEnd, rxEnd } of timings) {
        expect(rxEnd - txEnd).toBeCloseTo(propagationDelayOver(medium));
      }
    });

    it('should hand the frame to the data link layer on reception end', () => {
      const { trace } = runLink({ medium });

      const rxEndTimes = ofKind(trace, SIMULATION_EVENT.PHYSICAL_RX_END).map(({ time }) => time);
      const receivedTimes = indicationsTo(trace, LAYER.DATA_LINK).map(({ time }) => time);

      expect(receivedTimes).toEqual(rxEndTimes);
    });

    // t_hop = processing + transmission + propagation; queueing is 0 for the first packet,
    // and the other per-layer handoffs (encapsulation, frame -> packet, delivery) take no time
    it('should deliver the first packet one t_hop after the message is sent', () => {
      const run = runLink({ medium });

      const [sent] = sentMessages(run.trace);
      const [firstDelivery] = deliveredPackets(run);

      const hopTime = ROUTING_DELAY + TRANSMISSION_TIME + propagationDelayOver(medium);

      expect(firstDelivery.time - sent.time).toBeCloseTo(hopTime);
    });

    // every message is routed at once, then their packets leave back to back over the full-duplex
    // line, so the last one waits for the others to transmit and the rest is a single t_hop
    it('should deliver the last of the simultaneous messages once the others have transmitted', () => {
      const run = runLink({ medium });

      const [sent] = sentMessages(run.trace);
      const received = receivedMessages(run).at(-1)!;

      const deliveryTime = ROUTING_DELAY
        + MESSAGES_PER_SIDE * TRANSMISSION_TIME
        + propagationDelayOver(medium);

      expect(received.time - sent.time).toBeCloseTo(deliveryTime);
    });
  });

  describe('over a full-duplex link', () => {
    it('should start the next frame as soon as the previous one is transmitted', () => {
      const timings = getFrameTimings(runLink({ medium: LINK_MEDIUM.SATELLITE }).trace);

      expect(timings).toHaveLength(MESSAGES_PER_SIDE);

      for (let idx = 1; idx < timings.length; idx++) {
        expect(timings[idx].txStart).toBeCloseTo(timings[idx - 1].txEnd);
      }
    });
  });

  describe('over a half-duplex link', () => {
    it('should wait for the previous frame to clear the line before the next one', () => {
      const timings = getFrameTimings(runLink({ type: LINK_TYPE.HALF_DUPLEX }).trace);

      expect(timings).toHaveLength(MESSAGES_PER_SIDE);

      for (let idx = 1; idx < timings.length; idx++) {
        expect(timings[idx].txStart).toBeCloseTo(timings[idx - 1].rxEnd);
      }
    });

    it('should pay the turnaround delay every time the direction flips', () => {
      const timings = getFrameTimings(runLink({
        type: LINK_TYPE.HALF_DUPLEX,
        isExchange: true,
      }).trace);

      expect(timings).toHaveLength(2 * MESSAGES_PER_SIDE);

      for (let idx = 1; idx < timings.length; idx++) {
        const previous = timings[idx - 1];
        const current = timings[idx];
        const gap = current.direction === previous.direction ? 0 : TURNAROUND_DELAY;

        expect(current.txStart).toBeCloseTo(previous.rxEnd + gap);
      }
    });
  });
});

describe('Simulation: TCP', () => {
  // larger than one segment and than any single UDP datagram
  const LARGE_MESSAGE_SIZE = 1024;

  // A -> B over one line, a single large message at t = 0
  const runTcp = (bitErrorRate: number) => {
    const network = new Topology();
    const region = network.createRegion({ label: 'R' });

    const [a, b] = network.createManyNodes([
      {
        label: 'A',
        regionId: region.id,
        type: NODE_TYPE.WORKSTATION,
      },
      {
        label: 'B',
        regionId: region.id,
        type: NODE_TYPE.WORKSTATION,
      },
    ]);

    network.createManyLinks([
      {
        sourceId: a.id,
        targetId: b.id,
        bitErrorRate,
      },
    ]);

    const simulation = makeSimulation({
      stack: STACK.TCP_IPV4,
      network,
      routing: directRouting,
      traffic: {
        generators: [{
          kind: 'scripted',
          id: 1,
          sourceId: a.id,
          transmissions: [{
            time: 0,
            destinationId: b.id,
            size: LARGE_MESSAGE_SIZE,
          }],
        }],
      },
    });

    return simulation.run();
  };

  describe('over a clean line', () => {
    it('should deliver a message larger than a packet exactly once', () => {
      const received = receivedMessages(runTcp(0));

      expect(received.map(({ message }) => message)).toEqual([{
        id: '1::1',
        length: LARGE_MESSAGE_SIZE,
      }]);
    });

    it('should cancel every retransmission timer once its data is ACKed', () => {
      const simulation = runTcp(0);

      expect(retransmissionTimers(simulation.trace)).toHaveLength(0);
      expect(simulation.pendingEventCount).toBe(0);
    });
  });

  describe('over a lossy line', () => {
    // ~25% of the frames are corrupted
    const BIT_ERROR_RATE = 3e-4;

    it('should still deliver the message exactly once', () => {
      const received = receivedMessages(runTcp(BIT_ERROR_RATE));

      expect(received).toHaveLength(1);
    });

    it('should retransmit what was lost and then settle', () => {
      const simulation = runTcp(BIT_ERROR_RATE);

      expect(drops(simulation).length).toBeGreaterThan(0);
      expect(retransmissionTimers(simulation.trace).length).toBeGreaterThan(0);
      expect(simulation.pendingEventCount).toBe(0);
    });
  });
});

describe('Simulation: routing tables', () => {
  // A - B - C, with the lines costing 2 and 3
  const makeChain = (stack: StackKind, routing: RoutingPolicy) => {
    const network = new Topology();
    const region = network.createRegion({ label: 'R' });

    const [a, b, c] = network.createManyNodes(['A', 'B', 'C'].map((label) => ({
      label,
      regionId: region.id,
      type: NODE_TYPE.ROUTER,
    })));

    network.createManyLinks([
      {
        sourceId: a.id,
        targetId: b.id,
        weight: 2,
      },
      {
        sourceId: b.id,
        targetId: c.id,
        weight: 3,
      },
    ]);

    const { simulation } = makeSimulation({
      stack,
      network,
      routing,
      traffic: { generators: [] },
    });

    return {
      simulation,
      a,
      b,
      c,
    };
  };

  it.each([STACK.UDP_IPV4, STACK.UDP_X25])('should give out a node\'s table before the run over %s', (stack) => {
    const { simulation, a, b, c } = makeChain(stack, new LocalAdaptiveRP());

    const [A, B, C] = [a, b, c].map(({ id }) => simulation.network.getNode(id));

    expect(simulation.getRoutingTable(b.id)).toEqual(new Map([
      [A, new Map([[A, 2], [C, 8]])],
      [C, new Map([[A, 7], [C, 3]])],
    ]));

    expect(simulation.getRoutingTable(a.id)).toEqual(new Map([
      [B, new Map([[B, 2]])],
      [C, new Map([[B, 5]])],
    ]));
  });

  it('should give out an empty table if the routing policy loads none', () => {
    const { simulation, a } = makeChain(STACK.UDP_IPV4, directRouting);

    expect(simulation.getRoutingTable(a.id)).toEqual(new Map());
  });

  it('should refuse a node that does not exist', () => {
    const { simulation } = makeChain(STACK.UDP_IPV4, new LocalAdaptiveRP());

    expect(() => simulation.getRoutingTable(-1)).toThrow();
  });

  it('should replace one node\'s table when an update event says so, and not earlier', () => {
    const { simulation, a, b } = makeChain(STACK.UDP_IPV4, new LocalAdaptiveRP());

    const [A, B] = [a, b].map(({ id }) => simulation.network.getNode(id));
    const [oldA, oldB] = [a, b].map(({ id }) => simulation.getRoutingTable(id));
    const newA = new Map([[B, new Map([[B, 42]])]]);

    simulation.schedule(makeRoutingTableUpdateEvent(A, newA, 10));

    simulation.run(9);
    expect(simulation.getRoutingTable(a.id)).toBe(oldA);

    simulation.run(10);
    expect(simulation.getRoutingTable(a.id)).toBe(newA);
    expect(simulation.getRoutingTable(b.id)).toBe(oldB);
  });

  // Triangle: A reaches C straight (1) or through B (2 + 2), until its table says otherwise
  it.each([STACK.UDP_IPV4, STACK.UDP_X25])('should route by the new table after an update over %s', (stack) => {
    const network = new Topology();
    const region = network.createRegion({ label: 'R' });

    const [a, b, c] = network.createManyNodes([NODE_TYPE.WORKSTATION, NODE_TYPE.ROUTER, NODE_TYPE.WORKSTATION].map((type, idx) => ({
      label: 'ABC'[idx],
      regionId: region.id,
      type,
    })));

    network.createManyLinks([
      {
        sourceId: a.id,
        targetId: c.id,
        weight: 1,
        bitErrorRate: 0,
      },
      {
        sourceId: a.id,
        targetId: b.id,
        weight: 2,
        bitErrorRate: 0,
      },
      {
        sourceId: b.id,
        targetId: c.id,
        weight: 2,
        bitErrorRate: 0,
      },
    ]);

    const firstHopOf = (update: boolean) => {
      const { simulation, run } = makeSimulation({
        stack,
        network,
        routing: new LocalAdaptiveRP(),
        traffic: {
          generators: [{
            kind: 'scripted',
            id: 1,
            sourceId: a.id,
            transmissions: [{
              time: 100,
              destinationId: c.id,
              size: MESSAGE_SIZE,
            }],
          }],
        },
      });

      const [A, B, C] = [a, b, c].map(({ id }) => simulation.network.getNode(id));

      if (update) {
        simulation.schedule(makeRoutingTableUpdateEvent(A, new Map([[C, new Map([[C, 100], [B, 4]])]]), 50));
      }

      const { trace } = run();

      const transmission = trace.find((event) => event.kind === SIMULATION_EVENT.PHYSICAL_TX_START)!;

      return (transmission.data as { transmission: LineTransmission }).transmission.destination.label;
    };

    expect(firstHopOf(false)).toBe('C');
    expect(firstHopOf(true)).toBe('B');
  });
});
