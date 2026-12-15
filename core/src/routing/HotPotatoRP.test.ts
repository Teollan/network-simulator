import {
  describe,
  expect,
  it,
} from 'vitest';
import { Network } from '@netsim/core/network/Network';
import { NODE_TYPE } from '@netsim/core/network/node/Node.constants';
import { makeProtocolStack } from '@netsim/core/protocol/makeProtocolStack';
import { STACK } from '@netsim/core/protocol/ProtocolStack.constants';
import { makeRoutingPolicy } from '@netsim/core/routing/makeRoutingPolicy';
import { ROUTING_POLICY } from '@netsim/core/routing/routing.constants';
import { Simulation } from '@netsim/core/simulation/Simulation';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';

const SEED = 1;

// A - B - D, with a workstation W on a line of its own to A
const makeLine = () => {
  const network = new Network();
  const region = network.createRegion({ label: 'R' });

  const [a, b, d] = network.createManyNodes(['A', 'B', 'D'].map((label) => ({
    label,
    regionId: region.id,
    type: NODE_TYPE.ROUTER,
  })));
  const [w] = network.createManyNodes([{
    label: 'W',
    regionId: region.id,
    type: NODE_TYPE.WORKSTATION,
  }]);

  network.createManyLinks([
    {
      sourceId: a.id,
      targetId: b.id,
    },
    {
      sourceId: b.id,
      targetId: d.id,
    },
    {
      sourceId: a.id,
      targetId: w.id,
    },
  ]);

  const policy = makeRoutingPolicy({ kind: ROUTING_POLICY.HOT_POTATO }, SEED);
  const simulation = new Simulation({
    seed: SEED,
    network,
    stack: makeProtocolStack({
      stack: STACK.UDP_IPV4,
      mtu: 128,
      ttl: 10,
      routing: policy,
    }),
    traffic: { generators: [] },
  });

  const node = (label: string) => simulation.network.getNodes().find((node) => node.label === label)!;

  const route = (host: StatefulNode, destination: StatefulNode, exclude: StatefulNode[] = []) => (
    policy.route({
      host,
      previous: null,
      destination,
      topology: simulation.network,
      exclude,
    })
  );

  return {
    route,
    A: node('A'),
    B: node('B'),
    D: node('D'),
    W: node('W'),
  };
};

describe('HotPotatoRP', () => {
  it('should never route through a workstation it is not sending to', () => {
    const { route, A, B, D } = makeLine();

    expect(route(A, D, [B])).toEqual([]);
  });

  it('should still route to a workstation it is sending to', () => {
    const { route, A, W } = makeLine();

    expect(route(A, W)).toEqual([W]);
  });

  it('should never pick an excluded neighbor', () => {
    const { route, A, B, W } = makeLine();

    expect(route(A, W, [W])).not.toContain(W);
    expect(route(A, B, [B])).not.toContain(B);
  });
});
