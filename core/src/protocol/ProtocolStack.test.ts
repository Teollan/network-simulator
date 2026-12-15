import {
  describe,
  expect,
  it,
} from 'vitest';
import { SimulationApplicationProtocol } from '@netsim/core/protocol/application/impl/SimulationApplicationProtocol/SimulationApplicationProtocol';
import { Ethernet2 } from '@netsim/core/protocol/data-link/impl/Ethernet2/Ethernet2';
import { LAPB } from '@netsim/core/protocol/data-link/impl/LAPB/LAPB';
import { IPv4 } from '@netsim/core/protocol/network/impl/IPv4/IPv4';
import { X25 } from '@netsim/core/protocol/network/impl/X.25/X25';
import { SimulationPhysicalProtocol } from '@netsim/core/protocol/physical/impl/SimulationPhysicalProtocol/SimulationPhysicalProtocol';
import {
  linkProtocolStack,
  type ProtocolStack,
} from '@netsim/core/protocol/ProtocolStack';
import { TCP } from '@netsim/core/protocol/transport/impl/TCP/TCP';
import { UDP } from '@netsim/core/protocol/transport/impl/UDP/UDP';
import type { RoutingPolicy } from '@netsim/core/routing/RoutingPolicy';
import type { StatefulNetwork } from '@netsim/core/simulation/state/StatefulNetwork';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';

// Spec for a node's protocol stack: the protocols by layer, each linked to the layers next to it, both ways

// The protocols only keep these around until they handle something
const HOST = { id: 1 } as unknown as StatefulNode;
const ROUTING = { route: () => [] } as RoutingPolicy;
const TOPOLOGY = {} as StatefulNetwork;

// the TCP/IP stack the simulation runs by default
function makeInternetStack(): ProtocolStack {
  return {
    application: new SimulationApplicationProtocol(HOST, {
      generators: [],
      topology: TOPOLOGY,
    }),
    transport: new TCP(HOST, {
      mss: 100,
      timeout: 1000,
    }),
    network: new IPv4(HOST, {
      ttl: 64,
      routing: ROUTING,
      topology: TOPOLOGY,
    }),
    dataLink: new Ethernet2(HOST),
    physical: new SimulationPhysicalProtocol(HOST),
  };
}

describe('ProtocolStack', () => {
  it('should link every layer to the one below it', () => {
    const stack = linkProtocolStack(makeInternetStack());

    expect(stack.application.below).toBe(stack.transport);
    expect(stack.transport.below).toBe(stack.network);
    expect(stack.network.below).toBe(stack.dataLink);
    expect(stack.dataLink.below).toBe(stack.physical);
  });

  it('should link every layer to the one above it', () => {
    const stack = linkProtocolStack(makeInternetStack());

    expect(stack.physical.above).toBe(stack.dataLink);
    expect(stack.dataLink.above).toBe(stack.network);
    expect(stack.network.above).toBe(stack.transport);
    expect(stack.transport.above).toBe(stack.application);
  });

  it('should leave nothing above the application and below the physical layer', () => {
    const stack = linkProtocolStack(makeInternetStack());

    expect(stack.application.above).toBeNull();
    expect(stack.physical.below).toBeNull();
  });

  it('should hold the X.25 stack the same way', () => {
    const stack = linkProtocolStack({
      application: new SimulationApplicationProtocol(HOST, {
        generators: [],
        topology: TOPOLOGY,
      }),
      transport: new UDP(HOST, { mtu: 100 }),
      network: new X25(HOST, {
        routing: ROUTING,
        topology: TOPOLOGY,
      }),
      dataLink: new LAPB(HOST, { t1: 100 }),
      physical: new SimulationPhysicalProtocol(HOST),
    });

    expect(stack.network.below).toBe(stack.dataLink);
    expect(stack.dataLink.above).toBe(stack.network);
  });
});
