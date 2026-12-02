import {
  IPv4,
  IPV4_HEADER_LENGTH,
} from '@/modules/protocol/network/impl/IPv4/IPv4';
import {
  TCP,
  TCP_HEADER_LENGTH,
} from '@/modules/protocol/transport/impl/TCP/TCP';
import { UDP } from '@/modules/protocol/transport/impl/UDP/UDP';
import {
  TRANSPORT_PROTOCOL,
  type TransportProtocolKind,
} from '@/modules/protocol/transport/TransportData';
import type { TransportProtocol } from '@/modules/protocol/transport/TransportProtocol';
import type { RoutingPolicy } from '@/modules/routing/RoutingPolicy';
import { DEFAULT_RETRANSMISSION_TIMEOUT } from '@/modules/simulation/simulation.constants';
import type { Stack } from '@/modules/simulation/state/StatefulNode';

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
  init: (topology) => routing.init?.(topology),
});
