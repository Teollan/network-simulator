import { SimulationApplicationProtocol } from '@netsim/core/protocol/application/impl/SimulationApplicationProtocol/SimulationApplicationProtocol';
import { Ethernet2 } from '@netsim/core/protocol/data-link/impl/Ethernet2/Ethernet2';
import { LAPB } from '@netsim/core/protocol/data-link/impl/LAPB/LAPB';
import { IPv4 } from '@netsim/core/protocol/network/impl/IPv4/IPv4';
import { IPV4_HEADER_LENGTH } from '@netsim/core/protocol/network/impl/IPv4/IPv4.constants';
import { X25 } from '@netsim/core/protocol/network/impl/X.25/X25';
import { X25_HEADER_LENGTH } from '@netsim/core/protocol/network/impl/X.25/X25.constants';
import { SimulationPhysicalProtocol } from '@netsim/core/protocol/physical/impl/SimulationPhysicalProtocol/SimulationPhysicalProtocol';
import {
  type AnyProtocol,
  linkProtocolStack,
  type ProtocolStackFactory,
  type QueueingProtocol,
} from '@netsim/core/protocol/ProtocolStack';
import {
  STACK,
  type StackKind,
} from '@netsim/core/protocol/ProtocolStack.constants';
import { TCP } from '@netsim/core/protocol/transport/impl/TCP/TCP';
import { TCP_HEADER_LENGTH } from '@netsim/core/protocol/transport/impl/TCP/TCP.constants';
import { UDP } from '@netsim/core/protocol/transport/impl/UDP/UDP';
import {
  TRANSPORT_PROTOCOL,
  type TransportProtocolKind,
} from '@netsim/core/protocol/transport/TransportData';
import type { RoutingPolicy } from '@netsim/core/routing/RoutingPolicy';
import {
  DEFAULT_LAPB_T1,
  DEFAULT_RETRANSMISSION_TIMEOUT,
} from '@netsim/core/simulation/simulation.constants';
import type { StatefulNetwork } from '@netsim/core/simulation/state/StatefulNetwork';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';

export interface ProtocolStackConfig {
  stack: StackKind; // the same on every node: a run compares one stack against another
  mtu: number; // bytes, the largest packet a link carries
  ttl: number; // hops, IPv4 only
  routing: RoutingPolicy;
  retransmissionTimeout?: number; // ms, TCP only
  lapbT1?: number; // ms, LAPB only
}

const NETWORK = {
  IPV4: 'ipv4',
  X25: 'x25',
} as const;

type NetworkKind = typeof NETWORK[keyof typeof NETWORK];

const PROTOCOLS_BY_STACK: Record<StackKind, { transport: TransportProtocolKind;
  network: NetworkKind }> = {
  [STACK.TCP_IPV4]: {
    transport: TRANSPORT_PROTOCOL.TCP,
    network: NETWORK.IPV4,
  },
  [STACK.UDP_IPV4]: {
    transport: TRANSPORT_PROTOCOL.UDP,
    network: NETWORK.IPV4,
  },
  [STACK.TCP_X25]: {
    transport: TRANSPORT_PROTOCOL.TCP,
    network: NETWORK.X25,
  },
  [STACK.UDP_X25]: {
    transport: TRANSPORT_PROTOCOL.UDP,
    network: NETWORK.X25,
  },
};

const NETWORK_HEADER_LENGTH: Record<NetworkKind, number> = {
  [NETWORK.IPV4]: IPV4_HEADER_LENGTH,
  [NETWORK.X25]: X25_HEADER_LENGTH,
};

// The simulated application over the chosen transport, over IPv4 and Ethernet II or X.25 and LAPB,
// over the simulated line
export const makeProtocolStack = ({
  stack,
  mtu,
  ttl,
  routing,
  retransmissionTimeout = DEFAULT_RETRANSMISSION_TIMEOUT,
  lapbT1 = DEFAULT_LAPB_T1,
}: ProtocolStackConfig): ProtocolStackFactory => {
  const { transport, network } = PROTOCOLS_BY_STACK[stack];

  // whatever the transport puts out has to fit into a network packet that fits into the link MTU
  const payload = mtu - NETWORK_HEADER_LENGTH[network];

  const makeTransport = (host: StatefulNode): AnyProtocol => {
    switch (transport) {
      case TRANSPORT_PROTOCOL.UDP:
        return new UDP(host, { mtu: payload });
      case TRANSPORT_PROTOCOL.TCP:
        return new TCP(host, {
          mss: payload - TCP_HEADER_LENGTH,
          timeout: retransmissionTimeout,
        });
    }
  };

  const makeNetwork = (host: StatefulNode, topology: StatefulNetwork): AnyProtocol => {
    switch (network) {
      case NETWORK.IPV4:
        return new IPv4(host, {
          ttl,
          routing,
          topology,
        });
      case NETWORK.X25:
        return new X25(host, {
          routing,
          topology,
        });
    }
  };

  const makeDataLink = (host: StatefulNode): QueueingProtocol => {
    switch (network) {
      case NETWORK.IPV4:
        return new Ethernet2(host);
      case NETWORK.X25:
        return new LAPB(host, { t1: lapbT1 });
    }
  };

  return {
    make: (host, { topology, generators }) => linkProtocolStack({
      application: new SimulationApplicationProtocol(host, {
        generators,
        topology,
      }),
      transport: makeTransport(host),
      network: makeNetwork(host, topology),
      dataLink: makeDataLink(host),
      physical: new SimulationPhysicalProtocol(host),
    }),
    init: (topology) => routing.init?.(topology),
  };
};
