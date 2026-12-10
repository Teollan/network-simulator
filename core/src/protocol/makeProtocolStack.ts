import { Ethernet2 } from '@netsim/core/protocol/data-link/impl/Ethernet2/Ethernet2';
import {
  IPv4,
  IPV4_HEADER_LENGTH,
} from '@netsim/core/protocol/network/impl/IPv4/IPv4';
import {
  TCP,
  TCP_HEADER_LENGTH,
} from '@netsim/core/protocol/transport/impl/TCP/TCP';
import { UDP } from '@netsim/core/protocol/transport/impl/UDP/UDP';
import {
  TRANSPORT_PROTOCOL,
  type TransportProtocolKind,
} from '@netsim/core/protocol/transport/TransportData';
import type { TransportProtocol } from '@netsim/core/protocol/transport/TransportProtocol';
import type { RoutingPolicy } from '@netsim/core/routing/RoutingPolicy';
import { DEFAULT_RETRANSMISSION_TIMEOUT } from '@netsim/core/simulation/simulation.constants';
import type { Stack } from '@netsim/core/simulation/state/StatefulNode';

export interface ProtocolStackConfig {
  transport: TransportProtocolKind; // the same on every host: a run compares one transport against another
  mtu: number; // bytes, the largest packet a link carries
  ttl: number; // hops
  routing: RoutingPolicy;
  retransmissionTimeout?: number; // ms
}

export const makeProtocolStack = ({
  transport,
  mtu,
  ttl,
  routing,
  retransmissionTimeout = DEFAULT_RETRANSMISSION_TIMEOUT,
}: ProtocolStackConfig): Stack => ({
  transport: (): TransportProtocol => {
    // whatever the transport puts out has to fit into an IPv4 packet that fits into the link MTU
    switch (transport) {
      case TRANSPORT_PROTOCOL.UDP:
        return new UDP({ mtu: mtu - IPV4_HEADER_LENGTH });
      case TRANSPORT_PROTOCOL.TCP:
        return new TCP({
          mss: mtu - IPV4_HEADER_LENGTH - TCP_HEADER_LENGTH,
          timeout: retransmissionTimeout,
        });
    }
  },
  network: (host) => new IPv4(host, {
    ttl,
    routing,
  }),
  dataLink: (host) => new Ethernet2(host),
  init: (topology) => routing.init?.(topology),
});
