import { Topology } from '@netsim/core/network/Topology';
import { NODE_TYPE } from '@netsim/core/network/node/Node.constants';
import { makeProtocolStack } from '@netsim/core/protocol/makeProtocolStack';
import { IPV4_HEADER_LENGTH } from '@netsim/core/protocol/network/impl/IPv4/IPv4.constants';
import { TCP_HEADER_LENGTH } from '@netsim/core/protocol/transport/impl/TCP/TCP.constants';
import { UDP_HEADER_LENGTH } from '@netsim/core/protocol/transport/impl/UDP/UDP.constants';
import type { StackKind } from '@netsim/core/protocol/ProtocolStack.constants';
import type { RoutingPolicy } from '@netsim/core/routing/RoutingPolicy';
import { Simulation } from '@netsim/core/simulation/Simulation';
import type { SimulationObserver } from '@netsim/core/simulation/SimulationObserver';

// Shared by the reporter tests: one message over one line, and the sizes it should come out as

const SEED = 1;

export const MTU = 128; // bytes

export const MSS = MTU - IPV4_HEADER_LENGTH - TCP_HEADER_LENGTH; // 88 B
export const TCP_PACKET_HEADERS = IPV4_HEADER_LENGTH + TCP_HEADER_LENGTH; // 40 B
export const UDP_PACKET_HEADERS = IPV4_HEADER_LENGTH + UDP_HEADER_LENGTH; // 28 B

const directRouting: RoutingPolicy = {
  route: ({ host, destination }) => host.getAdjacentNodes().filter((node) => node === destination),
};

export interface RunOptions {
  stack: StackKind;
  size: number; // bytes
  bitErrorRate?: number;
  observers?: SimulationObserver[];
}

// A -> B over one line, a single message at t = 0
export const runSingleLink = ({ stack, size, bitErrorRate = 0, observers }: RunOptions) => {
  const network = new Topology();
  const region = network.createRegion({ label: 'R' });

  const [a, b] = network.createManyNodes(['A', 'B'].map((label) => ({
    label,
    regionId: region.id,
    type: NODE_TYPE.WORKSTATION,
  })));

  network.createManyLinks([{
    sourceId: a.id,
    targetId: b.id,
    bitErrorRate,
  }]);

  const simulation = new Simulation({
    seed: SEED,
    topology: {
      nodes: network.getNodes(),
      links: network.getLinks(),
    },
    stack: makeProtocolStack({
      stack,
      mtu: MTU,
      ttl: 10,
    }),
    routing: directRouting,
    traffic: {
      generators: [{
        kind: 'scripted',
        id: 1,
        sourceId: a.id,
        transmissions: [{
          time: 0,
          destinationId: b.id,
          size,
        }],
      }],
    },
    observers,
  });

  simulation.run();

  return simulation;
};
