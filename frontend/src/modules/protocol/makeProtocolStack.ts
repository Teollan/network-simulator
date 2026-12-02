import {
  IPv4,
  IPV4_HEADER_LENGTH,
} from '@/modules/protocol/network/impl/IPv4/IPv4';
import { UDP } from '@/modules/protocol/transport/impl/UDP/UDP';
import type { RoutingPolicy } from '@/modules/routing/RoutingPolicy';
import type { Stack } from '@/modules/simulation/state/StatefulNode';

export interface ProtocolStackConfig {
  mtu: number; // bytes, the largest packet a link carries
  ttl: number; // hops
  routing: RoutingPolicy;
}

// TODO: pick the transport per message once TCP is ready
export const makeProtocolStack = ({ mtu, ttl, routing }: ProtocolStackConfig): Stack => ({
  // a datagram has to fit into an IPv4 packet that fits into the link MTU
  transport: () => new UDP({ mtu: mtu - IPV4_HEADER_LENGTH }),
  network: (host) => new IPv4(host, {
    ttl,
    routing,
  }),
  init: (topology) => routing.init?.(topology),
});
