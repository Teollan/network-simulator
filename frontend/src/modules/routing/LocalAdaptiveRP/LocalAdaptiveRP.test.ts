import {
  describe,
  expect,
  it,
} from 'vitest';
import {
  LINK_TYPE,
  type LinkType,
} from '@/modules/network/Link';
import { Network } from '@/modules/network/Network';
import { TopologyBuilder } from '@/modules/network/builder/TopologyBuilder';
import { DEFAULT_TOPOLOGY_SPEC } from '@/modules/network/network.constants';
import { NODE_TYPE } from '@/modules/network/node/Node.constants';
import { HotPotatoRP } from '@/modules/routing/HotPotatoRP';
import { LocalAdaptiveRP } from '@/modules/routing/LocalAdaptiveRP/LocalAdaptiveRP';
import type { RoutingPolicy } from '@/modules/routing/RoutingPolicy';
import { Simulation } from '@/modules/simulation/Simulation';
import {
  PACKET_DROP_REASON,
  SIMULATION_EVENT_KIND,
  type SimulationEvent,
} from '@/modules/simulation/events/SimulationEvent';
import type { StatefulNode } from '@/modules/simulation/state/StatefulNode';
import type { Frame } from '@/modules/traffic/Frame';
import type { TrafficGeneratorConfig } from '@/modules/traffic/generator/generator.typedefs';

const SEED = 1;

const PACKETS = {
  maxSize: 128,
  maxHops: 10,
};

// Diamond: A reaches D via B (3 + 3 = 6) or via C (5 + 5 = 10)
//
//     B
//   /   \
// A       D
//   \   /
//     C
const makeDiamond = ({
  congestionAvoidanceFactor = 1,
  abType = LINK_TYPE.FULL_DUPLEX,
}: {
  congestionAvoidanceFactor?: number;
  abType?: LinkType;
} = {}) => {
  const network = new Network();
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

  const policy = new LocalAdaptiveRP({ congestionAvoidanceFactor });

  const simulation = new Simulation({
    seed: SEED,
    network,
    routing: policy,
    packets: PACKETS,
    traffic: { generators: [] },
  });

  const node = (label: string) => simulation.network.getNodes().find((node) => node.label === label)!;

  const route = (thisNode: StatefulNode, destination: StatefulNode, source: StatefulNode | null = null) => (
    policy.route({
      thisNode,
      source,
      destination,
    }, simulation)
  );

  return {
    policy,
    route,
    A: node('A'),
    B: node('B'),
    C: node('C'),
    D: node('D'),
  };
};

// only the queue length matters to the policy, so the frames can be placeholders
const fillQueue = (from: StatefulNode, to: StatefulNode, frames: number) => {
  const buffer = from.getBufferTo(to);

  for (let idx = 0; idx < frames; idx++) {
    buffer.push({} as Frame);
  }
};

describe('LocalAdaptiveRP: routing tables', () => {
  it('should hold the shortest-path distance between every pair of nodes', () => {
    const { policy, A, B, C, D } = makeDiamond();

    expect(policy.lookupDistance(A, A)).toBe(0);
    expect(policy.lookupDistance(A, B)).toBe(3);
    expect(policy.lookupDistance(A, C)).toBe(5);
    expect(policy.lookupDistance(A, D)).toBe(6);
    expect(policy.lookupDistance(C, B)).toBe(8);
  });

  it('should be symmetric', () => {
    const { policy, A, B, C, D } = makeDiamond();
    const nodes = [A, B, C, D];

    for (const x of nodes) {
      for (const y of nodes) {
        expect(policy.lookupDistance(x, y)).toBe(policy.lookupDistance(y, x));
      }
    }
  });
});

describe('LocalAdaptiveRP: next hop', () => {
  it('should take the shortest path on an idle network', () => {
    const { route, A, B, D } = makeDiamond();

    expect(route(A, D)).toEqual([B]);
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
    const network = new Network();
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
    const simulation = new Simulation({
      seed: SEED,
      network,
      routing: policy,
      packets: PACKETS,
      traffic: { generators: [] },
    });

    const [A, B] = simulation.network.getNodes();

    expect(policy.route({
      thisNode: B,
      source: A,
      destination: A,
    }, simulation)).toEqual([A]);
  });
});

describe('LocalAdaptiveRP: on the default topology', () => {
  const buildNetwork = () => new TopologyBuilder(SEED).build(DEFAULT_TOPOLOGY_SPEC);

  const ofKind = <K extends SimulationEvent['kind']>(trace: readonly SimulationEvent[], kind: K) => (
    trace.filter((event): event is Extract<SimulationEvent, { kind: K }> => event.kind === kind)
  );

  const getWorkstationIds = (network: Network) => (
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
      sourceId,
      transmissions: [{
        time: idx * IDLE_GAP,
        destinationId: workstationIds[(idx + 1) % workstationIds.length],
        size: PACKETS.maxSize,
      }],
    }));

    const simulation = new Simulation({
      seed: SEED,
      network,
      routing: policy,
      packets: PACKETS,
      traffic: { generators },
    });

    simulation.run();

    return {
      policy,
      simulation,
      messageCount: workstationIds.length,
    };
  };

  // frames that arrived, grouped by the packet they carried, in arrival order
  const getHopsByPacket = (trace: SimulationEvent[]) => {
    const hopsByPacket = new Map<number, Frame[]>();

    for (const { data } of ofKind(trace, SIMULATION_EVENT_KIND.PHYSICAL_RX_END)) {
      const hops = hopsByPacket.get(data.frame.packet.id) ?? [];

      hops.push(data.frame);
      hopsByPacket.set(data.frame.packet.id, hops);
    }

    return hopsByPacket;
  };

  const getDelivered = (trace: SimulationEvent[]) => (
    ofKind(trace, SIMULATION_EVENT_KIND.PACKET_RECEIVED)
      .filter(({ data }) => data.packet.destination === data.thisNode)
      .map(({ data }) => data.packet)
  );

  it('should follow a shortest path on an idle network when the factor is 0', () => {
    const { policy, simulation, messageCount } = runIdle();
    const hopsByPacket = getHopsByPacket(simulation.trace);
    const delivered = getDelivered(simulation.trace);

    // corrupted packets are dropped, but most should make it
    expect(delivered.length).toBeGreaterThan(messageCount / 2);

    for (const packet of delivered) {
      const cost = hopsByPacket.get(packet.id)!
        .reduce((sum, frame) => sum + frame.source.getLinkTo(frame.destination).weight, 0);

      // compare costs, not paths: equal-cost paths are both valid
      expect(cost).toBe(policy.lookupDistance(packet.source, packet.destination));
    }
  });

  it('should never route through a workstation that is not the destination', () => {
    const { simulation } = runIdle();

    for (const hops of getHopsByPacket(simulation.trace).values()) {
      for (const frame of hops) {
        if (frame.destination.type === NODE_TYPE.WORKSTATION) {
          expect(frame.destination).toBe(frame.packet.destination);
        }
      }
    }
  });

  // Shortest paths by weight on the default topology can take more than the default 10 hops,
  // so give the loaded runs headroom: drops then come from routing loops, not long paths
  const LOADED_PACKETS = {
    ...PACKETS,
    maxHops: 20,
  };

  const runLoaded = (routing: RoutingPolicy) => {
    const network = buildNetwork();

    const generators: TrafficGeneratorConfig[] = getWorkstationIds(network).map((sourceId) => ({
      kind: 'poisson',
      sourceId,
      rate: 0.002,
      destination: { kind: 'uniform' },
      size: {
        kind: 'constant',
        size: 1024,
      },
    }));

    const simulation = new Simulation({
      seed: SEED,
      network,
      routing,
      packets: LOADED_PACKETS,
      traffic: { generators },
    });

    simulation.run(10_000);

    return ofKind(simulation.trace, SIMULATION_EVENT_KIND.PACKET_DROPPED)
      .filter(({ data }) => data.reason === PACKET_DROP_REASON.HOP_LIMIT)
      .length;
  };

  it('should never loop under load when the factor is 0', () => {
    expect(runLoaded(new LocalAdaptiveRP({ congestionAvoidanceFactor: 0 }))).toBe(0);
  });

  it('should lose far fewer packets to the hop limit than hot potato under the same load', () => {
    const localAdaptive = runLoaded(new LocalAdaptiveRP());
    const hotPotato = runLoaded(new HotPotatoRP());

    expect(localAdaptive).toBeLessThan(hotPotato / 10);
  });
});
