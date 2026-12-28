import {
  describe,
  expect,
  it,
} from 'vitest';
import {
  LINK_TYPE,
  type LinkType,
} from '@netsim/core/network/Link';
import { Topology } from '@netsim/core/network/Topology';
import { TopologyBuilder } from '@netsim/core/network/builder/TopologyBuilder';
import { DEFAULT_TOPOLOGY_SPEC } from '@netsim/core/network/network.constants';
import { NODE_TYPE } from '@netsim/core/network/node/Node.constants';
import { makeProtocolStack } from '@netsim/core/protocol/makeProtocolStack';
import { TraceReporter } from '@netsim/core/reporting/impls/TraceReporter/TraceReporter';
import {
  STACK,
  type StackKind,
} from '@netsim/core/protocol/ProtocolStack.constants';
import type { Ethernet2Frame } from '@netsim/core/protocol/data-link/impl/Ethernet2/Ethernet2.frame';
import { IPV4_HEADER_LENGTH } from '@netsim/core/protocol/network/impl/IPv4/IPv4.constants';
import type { IPv4Packet } from '@netsim/core/protocol/network/impl/IPv4/IPv4.packet';
import type { Transmission } from '@netsim/core/protocol/physical/impl/SimulationPhysicalProtocol/SimulationPhysicalProtocol.transmission';
import { UDP_HEADER_LENGTH } from '@netsim/core/protocol/transport/impl/UDP/UDP.constants';
import { LocalAdaptiveRP } from '@netsim/core/routing/LocalAdaptiveRP/LocalAdaptiveRP';
import type { RoutingPolicy } from '@netsim/core/routing/RoutingPolicy';
import {
  Simulation,
  type SimulationConfig,
} from '@netsim/core/simulation/Simulation';
import {
  PACKET_DROP_REASON,
  SIMULATION_EVENT,
  type SimulationEvent,
} from '@netsim/core/simulation/events/SimulationEvent';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';
import type { TrafficGeneratorConfig } from '@netsim/core/traffic/generator/generator.typedefs';
import { constantly } from '@netsim/core/util/functional';

const SEED = 1;

const MTU = 128; // bytes
const TTL = 10; // hops

// the largest message that still fits into a single UDP datagram
const MAX_MESSAGE_SIZE = MTU - IPV4_HEADER_LENGTH - UDP_HEADER_LENGTH;

interface TestSimulationConfig {
  network: Topology;
  stack?: StackKind;
  routing: RoutingPolicy;
  ttl?: number;
  traffic?: SimulationConfig['traffic'];
  observers?: SimulationConfig['observers'];
}

// a UDP over IPv4 stack over the given routing, with no traffic unless asked
const makeSimulation = ({ ttl = TTL, stack = STACK.UDP_IPV4, network, routing, traffic = { generators: [] }, observers }: TestSimulationConfig) => (
  new Simulation({
    seed: SEED,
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
    observers,
  })
);

const tableOf = (node: StatefulNode) => node.stack.network.getRoutingTable();

const costVia = (source: StatefulNode, transit: StatefulNode, destination: StatefulNode) => (
  tableOf(source).get(destination)!.get(transit)!
);

const shortestCost = (source: StatefulNode, destination: StatefulNode) => (
  source === destination ? 0 : Math.min(...tableOf(source).get(destination)!.values())
);

// Diamond: A reaches D via B (3 + 3 = 6) or via C (5 + 5 = 10)
//
//     B
//   /   \
// A       D
//   \   /
//     C
// withWorkstation adds a workstation W on a line of its own to A
const makeDiamond = ({
  congestionAvoidanceFactor = 1,
  abType = LINK_TYPE.FULL_DUPLEX,
  withWorkstation = false,
}: {
  congestionAvoidanceFactor?: number;
  abType?: LinkType;
  withWorkstation?: boolean;
} = {}) => {
  const network = new Topology();
  const region = network.createRegion({ label: 'R' });

  const [a, b, c, d] = network.createManyNodes(['A', 'B', 'C', 'D'].map((label) => ({
    label,
    regionId: region.id,
    type: NODE_TYPE.ROUTER,
  })));

  network.createManyLinks([
    {
      sourceId: a.id,
      targetId: b.id,
      weight: 3,
      type: abType,
    },
    {
      sourceId: b.id,
      targetId: d.id,
      weight: 3,
    },
    {
      sourceId: a.id,
      targetId: c.id,
      weight: 5,
    },
    {
      sourceId: c.id,
      targetId: d.id,
      weight: 5,
    },
  ]);

  if (withWorkstation) {
    const [w] = network.createManyNodes([{
      label: 'W',
      regionId: region.id,
      type: NODE_TYPE.WORKSTATION,
    }]);

    network.createManyLinks([{
      sourceId: a.id,
      targetId: w.id,
      weight: 1,
    }]);
  }

  const policy = new LocalAdaptiveRP({ congestionAvoidanceFactor });

  const simulation = makeSimulation({
    network,
    routing: policy,
  });

  const node = (label: string) => simulation.network.getNodes().find((node) => node.label === label)!;

  const route = (
    thisNode: StatefulNode,
    destination: StatefulNode,
    source: StatefulNode | null = null,
    exclude: StatefulNode[] = [],
  ) => (
    policy.route({
      host: thisNode,
      table: tableOf(thisNode),
      previous: source,
      destination,
      topology: simulation.network,
      exclude,
    })
  );

  return {
    route,
    A: node('A'),
    B: node('B'),
    C: node('C'),
    D: node('D'),
    W: node('W'),
  };
};

// only the queue length matters to the policy, so the packets can be placeholders;
// the first one takes the line, which the policy counts like one more queued frame
const fillQueue = (from: StatefulNode, to: StatefulNode, frames: number) => {
  for (let idx = 0; idx < frames; idx++) {
    from.stack.dataLink.onRequest!({
      data: {},
      context: {
        next: to,
        length: 0,
      },
    });
  }
};

describe('LocalAdaptiveRP: routing tables', () => {
  it('should hold the shortest-path distance between every pair of nodes', () => {
    const { A, B, C, D } = makeDiamond();

    expect(shortestCost(A, A)).toBe(0);
    expect(shortestCost(A, B)).toBe(3);
    expect(shortestCost(A, C)).toBe(5);
    expect(shortestCost(A, D)).toBe(6);
    expect(shortestCost(C, B)).toBe(8);
  });

  it('should give every node a cost for each of its own lines', () => {
    const { A, B, C, D } = makeDiamond();

    expect(costVia(A, B, D)).toBe(6);
    expect(costVia(A, C, D)).toBe(10);
  });

  it('should give out a node\'s whole table, by destination and line', () => {
    const { A, B, C, D } = makeDiamond();

    // the diamond is a ring, so the far way round is always a finite cost too
    expect(tableOf(A)).toEqual(new Map([
      [B, new Map([[B, 3], [C, 13]])],
      [C, new Map([[B, 11], [C, 5]])],
      [D, new Map([[B, 6], [C, 10]])],
    ]));
  });

  // Triangle: the cheapest path A -> B -> C (1 + 1) is longer than the direct line (10)
  it('should prefer a cheaper path over a direct line', () => {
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
        weight: 1,
      },
      {
        sourceId: b.id,
        targetId: c.id,
        weight: 1,
      },
      {
        sourceId: a.id,
        targetId: c.id,
        weight: 10,
      },
    ]);

    const policy = new LocalAdaptiveRP();

    const simulation = makeSimulation({
      network,
      routing: policy,
    });

    const [A, B, C] = simulation.network.getNodes();

    expect(costVia(A, B, C)).toBe(2);
    expect(costVia(A, C, C)).toBe(10);

    expect(shortestCost(A, C)).toBe(2);

    expect(policy.route({
      host: A,
      table: tableOf(A),
      previous: null,
      destination: C,
      topology: simulation.network,
    })).toEqual([B]);
  });

  it('should count every hop the same under the hop metric', () => {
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
        weight: 1,
      },
      {
        sourceId: b.id,
        targetId: c.id,
        weight: 1,
      },
      {
        sourceId: a.id,
        targetId: c.id,
        weight: 10,
      },
    ]);

    const policy = new LocalAdaptiveRP({ metric: constantly(1) }); // Count hops

    const simulation = makeSimulation({
      network,
      routing: policy,
    });

    const [A, B, C] = simulation.network.getNodes();

    expect(costVia(A, B, C)).toBe(2);
    expect(costVia(A, C, C)).toBe(1);
    expect(shortestCost(A, C)).toBe(1);

    // the weight-10 direct line now wins: it is a single hop
    expect(policy.route({
      host: A,
      table: tableOf(A),
      previous: null,
      destination: C,
      topology: simulation.network,
    })).toEqual([C]);
  });

  it('should be symmetric', () => {
    const { A, B, C, D } = makeDiamond();
    const nodes = [A, B, C, D];

    for (const x of nodes) {
      for (const y of nodes) {
        expect(shortestCost(x, y)).toBe(shortestCost(y, x));
      }
    }
  });
});

describe('LocalAdaptiveRP: next hop', () => {
  it('should take the shortest path on an idle network', () => {
    const { route, A, B, D } = makeDiamond();

    expect(route(A, D)).toEqual([B]);
  });

  it('should never pick an excluded neighbor, taking the next best one instead', () => {
    const { route, A, B, C, D } = makeDiamond();

    expect(route(A, D, null, [B])).toEqual([C]);
  });

  it('should find no route when every neighbor is excluded', () => {
    const { route, A, B, C, D } = makeDiamond();

    expect(route(A, D, null, [B, C])).toEqual([]);
  });

  it('should never route through a workstation it is not sending to', () => {
    const { route, A, B, C, D } = makeDiamond({ withWorkstation: true });

    expect(route(A, D, null, [B, C])).toEqual([]);
  });

  it('should still route to a workstation it is sending to', () => {
    const { route, A, W } = makeDiamond({ withWorkstation: true });

    expect(route(A, W)).toEqual([W]);
  });

  it('should go straight to the destination when it is the cheapest neighbor', () => {
    const { route, A, B } = makeDiamond();

    expect(route(A, B)).toEqual([B]);
  });

  it('should ignore queues when the congestion avoidance factor is 0', () => {
    const { route, A, B, D } = makeDiamond({ congestionAvoidanceFactor: 0 });

    fillQueue(A, B, 50);

    expect(route(A, D)).toEqual([B]);
  });

  // via B: 6 + q, via C: 10, so the detour wins from q = 5
  it('should keep the shortest path while its queue costs less than the detour', () => {
    const { route, A, B, D } = makeDiamond();

    fillQueue(A, B, 4);

    expect(route(A, D)).toEqual([B]);
  });

  it('should detour once the queue costs more than the detour', () => {
    const { route, A, B, C, D } = makeDiamond();

    fillQueue(A, B, 5);

    expect(route(A, D)).toEqual([C]);
  });

  // a half-duplex queue counts double: 6 + 2q > 10 from q = 3
  it('should count a half-duplex queue twice', () => {
    const { route, A, B, C, D } = makeDiamond({ abType: LINK_TYPE.HALF_DUPLEX });

    fillQueue(A, B, 2);
    expect(route(A, D)).toEqual([B]);

    fillQueue(A, B, 1);
    expect(route(A, D)).toEqual([C]);
  });

  it('should never send a packet back over the line it came from', () => {
    const { route, A, B, C, D } = makeDiamond();

    // the best path from B to A is the direct line, but the packet came from A
    expect(route(B, A, A)).toEqual([D]);
    expect(route(B, C, A)).toEqual([D]);
  });

  it('should send a packet back from a dead end', () => {
    const network = new Topology();
    const region = network.createRegion({ label: 'R' });

    const [a, b] = network.createManyNodes(['A', 'B'].map((label) => ({
      label,
      regionId: region.id,
      type: NODE_TYPE.ROUTER,
    })));

    network.createManyLinks([{
      sourceId: a.id,
      targetId: b.id,
    }]);

    const policy = new LocalAdaptiveRP();
    const simulation = makeSimulation({
      network,
      routing: policy,
    });

    const [A, B] = simulation.network.getNodes();

    expect(policy.route({
      host: B,
      table: tableOf(B),
      previous: A,
      destination: A,
      topology: simulation.network,
    })).toEqual([A]);
  });
});

describe('LocalAdaptiveRP: on the default topology', () => {
  const buildNetwork = () => new TopologyBuilder(SEED).build(DEFAULT_TOPOLOGY_SPEC);

  const ofKind = <K extends SimulationEvent['kind']>(trace: readonly SimulationEvent[], kind: K) => (
    trace.filter((event): event is Extract<SimulationEvent, { kind: K }> => event.kind === kind)
  );

  const getWorkstationIds = (network: Topology) => (
    network.getNodes().filter((node) => node.type === NODE_TYPE.WORKSTATION).map(({ id }) => id)
  );

  // One single-packet message from each workstation to the next one, far enough apart
  // that each crosses an idle network (a path has at most a couple of satellite hops)
  const IDLE_GAP = 5_000;

  const runIdle = () => {
    const network = buildNetwork();
    const workstationIds = getWorkstationIds(network);
    const policy = new LocalAdaptiveRP({ congestionAvoidanceFactor: 0 });

    const generators: TrafficGeneratorConfig[] = workstationIds.map((sourceId, idx) => ({
      kind: 'scripted',
      id: sourceId,
      sourceId,
      transmissions: [{
        time: idx * IDLE_GAP,
        destinationId: workstationIds[(idx + 1) % workstationIds.length],
        size: MAX_MESSAGE_SIZE,
      }],
    }));

    const recorder = new TraceReporter();

    const simulation = makeSimulation({
      network,
      routing: policy,
      traffic: { generators },
      observers: [recorder],
    });

    simulation.run();

    return {
      trace: recorder.report(),
      messageCount: workstationIds.length,
    };
  };

  // IPv4 numbers packets per source, so a packet is its source and identification
  const packetKey = ({ source, id }: IPv4Packet) => `${source.id}/${id}`;

  const packetOf = ({ frame }: Transmission) => (frame as Ethernet2Frame<IPv4Packet>).data;

  // transmissions that arrived, grouped by the packet they carried, in arrival order
  const getHopsByPacket = (trace: SimulationEvent[]) => {
    const hopsByPacket = new Map<string, Transmission[]>();

    for (const { data } of ofKind(trace, SIMULATION_EVENT.PHYSICAL_RX_END)) {
      const key = packetKey(packetOf(data.transmission));
      const hops = hopsByPacket.get(key) ?? [];

      hops.push(data.transmission);
      hopsByPacket.set(key, hops);
    }

    return hopsByPacket;
  };

  // packets that made it intact over their last hop, into their destination
  const getDelivered = (trace: SimulationEvent[]) => (
    ofKind(trace, SIMULATION_EVENT.PHYSICAL_RX_END)
      .map(({ data }) => data.transmission)
      .filter((transmission) => !transmission.corrupted && transmission.destination === packetOf(transmission).destination)
      .map(packetOf)
  );

  it('should follow a shortest path on an idle network when the factor is 0', () => {
    const { trace, messageCount } = runIdle();
    const hopsByPacket = getHopsByPacket(trace);
    const delivered = getDelivered(trace);

    // corrupted packets are dropped, but most should make it
    expect(delivered.length).toBeGreaterThan(messageCount / 2);

    for (const packet of delivered) {
      const cost = hopsByPacket.get(packetKey(packet))!
        .reduce((sum, hop) => sum + hop.source.getLinkTo(hop.destination).weight, 0);

      // compare costs, not paths: equal-cost paths are both valid
      expect(cost).toBe(shortestCost(packet.source, packet.destination));
    }
  });

  it('should never route through a workstation that is not the destination', () => {
    const { trace } = runIdle();

    for (const hops of getHopsByPacket(trace).values()) {
      for (const hop of hops) {
        if (hop.destination.type === NODE_TYPE.WORKSTATION) {
          expect(hop.destination).toBe(packetOf(hop).destination);
        }
      }
    }
  });

  // Shortest paths by weight on the default topology can take more than the default 10 hops,
  // so give the loaded runs headroom: drops then come from routing loops, not long paths
  const LOADED_TTL = 20;

  // UDP doesn't split, so the load comes in single-packet messages: 8 of them per
  // 1024 B message of the old load keep the packet rate the same
  const runLoaded = (routing: RoutingPolicy) => {
    const network = buildNetwork();

    const generators: TrafficGeneratorConfig[] = getWorkstationIds(network).map((sourceId) => ({
      kind: 'poisson',
      id: sourceId,
      sourceId,
      rate: 0.002 * 8,
      destination: { kind: 'uniform' },
      size: {
        kind: 'constant',
        size: MAX_MESSAGE_SIZE,
      },
    }));

    const recorder = new TraceReporter();

    const simulation = makeSimulation({
      ttl: LOADED_TTL,
      network,
      routing,
      traffic: { generators },
      observers: [recorder],
    });

    simulation.run(10_000);

    return ofKind(recorder.report(), SIMULATION_EVENT.DROP)
      .filter(({ data }) => data.reason === PACKET_DROP_REASON.HOP_LIMIT)
      .length;
  };

  it('should never loop under load when the factor is 0', () => {
    expect(runLoaded(new LocalAdaptiveRP({ congestionAvoidanceFactor: 0 }))).toBe(0);
  });
});
