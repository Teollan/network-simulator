import { SimulationApplicationProtocol } from '@netsim/core/protocol/application/impl/SimulationApplicationProtocol/SimulationApplicationProtocol';
import { Ethernet2 } from '@netsim/core/protocol/data-link/impl/Ethernet2/Ethernet2';
import { IPv4 } from '@netsim/core/protocol/network/impl/IPv4/IPv4';
import { IPV4_HEADER_LENGTH } from '@netsim/core/protocol/network/impl/IPv4/IPv4.constants';
import { SimulationPhysicalProtocol } from '@netsim/core/protocol/physical/impl/SimulationPhysicalProtocol/SimulationPhysicalProtocol';
import {
  type AnyProtocol,
  linkProtocolStack,
  type ProtocolStackFactory,
} from '@netsim/core/protocol/ProtocolStack';
import { TCP } from '@netsim/core/protocol/transport/impl/TCP/TCP';
import { TCP_HEADER_LENGTH } from '@netsim/core/protocol/transport/impl/TCP/TCP.constants';
import { UDP } from '@netsim/core/protocol/transport/impl/UDP/UDP';
import {
  TRANSPORT_PROTOCOL,
  type TransportProtocolKind,
} from '@netsim/core/protocol/transport/TransportData';
import type { RoutingPolicy } from '@netsim/core/routing/RoutingPolicy';
import { DEFAULT_RETRANSMISSION_TIMEOUT } from '@netsim/core/simulation/simulation.constants';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';

export interface ProtocolStackConfig {
  transport: TransportProtocolKind; // the same on every host: a run compares one transport against another
  mtu: number; // bytes, the largest packet a link carries
  ttl: number; // hops
  routing: RoutingPolicy;
  retransmissionTimeout?: number; // ms
}

// The TCP/IP stack: the simulated application over the chosen transport, IPv4, Ethernet II and the simulated line
export const makeProtocolStack = ({
  transport,
  mtu,
  ttl,
  routing,
  retransmissionTimeout = DEFAULT_RETRANSMISSION_TIMEOUT,
}: ProtocolStackConfig): ProtocolStackFactory => {
  // whatever the transport puts out has to fit into an IPv4 packet that fits into the link MTU
  const makeTransport = (host: StatefulNode): AnyProtocol => {
    switch (transport) {
      case TRANSPORT_PROTOCOL.UDP:
        return new UDP(host, { mtu: mtu - IPV4_HEADER_LENGTH });
      case TRANSPORT_PROTOCOL.TCP:
        return new TCP(host, {
          mss: mtu - IPV4_HEADER_LENGTH - TCP_HEADER_LENGTH,
          timeout: retransmissionTimeout,
        });
    }
  };

  return {
    make: (host, { topology, generators }) => linkProtocolStack({
      application: new SimulationApplicationProtocol(host, {
        generators,
        topology,
      }),
      transport: makeTransport(host),
      network: new IPv4(host, {
        ttl,
        routing,
        topology,
      }),
      dataLink: new Ethernet2(host),
      physical: new SimulationPhysicalProtocol(host),
    }),
    init: (topology) => routing.init?.(topology),
  };
};
