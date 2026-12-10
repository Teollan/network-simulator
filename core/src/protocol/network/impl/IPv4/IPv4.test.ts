import {
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import {
  NETWORK_ACTION,
  type NetworkAction,
} from '@netsim/core/protocol/network/NetworkAction';
import type { IPv4Packet } from '@netsim/core/protocol/network/impl/IPv4/IPv4Packet';
import {
  IPv4,
  IPV4_HEADER_LENGTH,
} from '@netsim/core/protocol/network/impl/IPv4/IPv4';
import {
  type TransportData,
  TRANSPORT_PROTOCOL,
} from '@netsim/core/protocol/transport/TransportData';
import type { TcpSegment } from '@netsim/core/protocol/transport/impl/TCP/TCP';
import {
  UDP_HEADER_LENGTH,
  type UdpDatagram,
} from '@netsim/core/protocol/transport/impl/UDP/UDP';
import type { RoutingPolicy } from '@netsim/core/routing/RoutingPolicy';
import { PACKET_DROP_REASON } from '@netsim/core/simulation/events/SimulationEvent';
import type { StatefulNetwork } from '@netsim/core/simulation/state/StatefulNetwork';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';

// Spec for the IPv4-like protocol (RFC 791, forwarding rules from RFC 1812):
// - the source sends without touching TTL; every router decrements it by one before forwarding
//   and discards the packet once it reaches 0; the destination never checks it
// - Total Length = 20 B header + transport length; Protocol names the transport inside
// - every datagram a host originates gets its own Identification
// - IP never deduplicates datagrams, that is the transport's job
// - IP never fragments: TCP splits by MSS and UDP refuses anything over the MTU

const TTL = 64;

// IPv4 only carries node references around, it never calls into them
const A = { id: 'A' } as unknown as StatefulNode; // source
const R = { id: 'R' } as unknown as StatefulNode; // router
const B = { id: 'B' } as unknown as StatefulNode; // destination

const TOPOLOGY = {} as StatefulNetwork;

function makeRouting(...nextHops: StatefulNode[]): RoutingPolicy {
  return { route: vi.fn(() => nextHops) };
}

function makeIPv4(host: StatefulNode, routing: RoutingPolicy = makeRouting(B)): IPv4 {
  return new IPv4(host, {
    ttl: TTL,
    routing,
  });
}

function makeDatagram(id: number, length = 64, source = A): UdpDatagram {
  return {
    protocol: TRANSPORT_PROTOCOL.UDP,
    source,
    destination: B,
    length: UDP_HEADER_LENGTH + length,
    data: {
      id,
      length,
    },
  };
}

// Only the fields IPv4 reads: addressing, protocol and length
function makeSegment(): TcpSegment {
  return {
    protocol: TRANSPORT_PROTOCOL.TCP,
    source: A,
    destination: B,
    length: 20,
  } as TcpSegment;
}

// The packet A's IPv4 builds for the given transport data
function originate(data: TransportData, sender = makeIPv4(data.source)): IPv4Packet {
  const [action] = sender.onSend(data);

  if (action.kind !== NETWORK_ACTION.ROUTE) {
    throw Error('Expected the source to route its packet');
  }

  return action.data as IPv4Packet;
}

function receiveAll(ip: IPv4, packets: IPv4Packet[], previous: StatefulNode = R): NetworkAction[] {
  return packets.flatMap((packet) => ip.onReceive(packet, { previous }));
}

function kinds(actions: NetworkAction[]) {
  return actions.map((action) => action.kind);
}

describe('IPv4', () => {
  describe('onSend', () => {
    it('should hand the packet to routing without an incoming neighbour', () => {
      const ip = makeIPv4(A);

      const actions = ip.onSend(makeDatagram(1));

      expect(actions).toHaveLength(1);
      expect(actions[0]).toMatchObject({
        kind: NETWORK_ACTION.ROUTE,
        previous: null,
      });
    });

    it('should address the packet like the transport data', () => {
      const packet = originate(makeDatagram(1));

      expect(packet.source).toBe(A);
      expect(packet.destination).toBe(B);
    });

    it('should start with the configured TTL', () => {
      const packet = originate(makeDatagram(1));

      expect(packet.ttl).toBe(TTL);
    });

    it('should count the header in the total length', () => {
      const datagram = makeDatagram(1, 64);

      const packet = originate(datagram);

      expect(IPV4_HEADER_LENGTH).toBe(20);
      expect(packet.length).toBe(IPV4_HEADER_LENGTH + datagram.length);
    });

    it('should name UDP as the protocol of a datagram', () => {
      const packet = originate(makeDatagram(1));

      expect(packet.protocol).toBe(TRANSPORT_PROTOCOL.UDP);
    });

    it('should name TCP as the protocol of a segment', () => {
      const packet = originate(makeSegment());

      expect(packet.protocol).toBe(TRANSPORT_PROTOCOL.TCP);
    });

    it('should carry the transport data as is', () => {
      const datagram = makeDatagram(1);

      const packet = originate(datagram);

      expect(packet.data).toBe(datagram);
    });

    it('should give every datagram its own identification', () => {
      const ip = makeIPv4(A);

      const ids = [1, 2, 3].map((id) => originate(makeDatagram(id), ip).id);

      expect(new Set(ids).size).toBe(3);
    });
  });

  describe('onRoute', () => {
    it('should forward the packet to the next hop the policy picks', () => {
      const ip = makeIPv4(R, makeRouting(B));
      const packet = originate(makeDatagram(1));

      const actions = ip.onRoute(packet, {
        previous: A,
        topology: TOPOLOGY,
      });

      expect(actions).toEqual([{
        kind: NETWORK_ACTION.FORWARD,
        next: B,
        data: packet,
      }]);
    });

    it('should ask the policy with this host, the incoming neighbour and the destination', () => {
      const routing = makeRouting(B);
      const ip = makeIPv4(R, routing);

      ip.onRoute(originate(makeDatagram(1)), {
        previous: A,
        topology: TOPOLOGY,
      });

      expect(routing.route).toHaveBeenCalledWith(expect.objectContaining({
        host: R,
        previous: A,
        destination: B,
        topology: TOPOLOGY,
      }));
    });

    it('should drop the packet when the policy finds no route', () => {
      const ip = makeIPv4(R, makeRouting());
      const packet = originate(makeDatagram(1));

      const actions = ip.onRoute(packet, {
        previous: A,
        topology: TOPOLOGY,
      });

      expect(actions).toEqual([{
        kind: NETWORK_ACTION.DROP,
        data: packet,
        reason: PACKET_DROP_REASON.NO_ROUTE,
      }]);
    });
  });

  describe('onReceive in transit', () => {
    it('should decrement TTL by one and route the packet on', () => {
      const ip = makeIPv4(R);
      const packet = originate(makeDatagram(1));

      const actions = ip.onReceive(packet, { previous: A });

      expect(actions).toEqual([{
        kind: NETWORK_ACTION.ROUTE,
        previous: A,
        data: {
          ...packet,
          ttl: TTL - 1,
        },
      }]);
    });

    it('should route away from the neighbour the packet came from', () => {
      const ip = makeIPv4(R);

      const [action] = ip.onReceive(originate(makeDatagram(1)), { previous: A });

      expect(action).toMatchObject({ previous: A });
    });

    it('should not mutate the incoming packet', () => {
      const ip = makeIPv4(R);
      const packet = originate(makeDatagram(1));

      ip.onReceive(packet, { previous: A });

      expect(packet.ttl).toBe(TTL);
    });

    it('should still forward a packet that arrives with TTL 2', () => {
      const ip = makeIPv4(R);
      const packet = {
        ...originate(makeDatagram(1)),
        ttl: 2,
      };

      const [action] = ip.onReceive(packet, { previous: A });

      expect(action).toMatchObject({
        kind: NETWORK_ACTION.ROUTE,
        data: { ttl: 1 },
      });
    });

    it('should drop a packet whose TTL runs out', () => {
      const ip = makeIPv4(R);
      const packet = {
        ...originate(makeDatagram(1)),
        ttl: 1,
      };

      const actions = ip.onReceive(packet, { previous: A });

      expect(actions).toEqual([{
        kind: NETWORK_ACTION.DROP,
        data: packet,
        reason: PACKET_DROP_REASON.HOP_LIMIT,
      }]);
    });
  });

  describe('onReceive at the destination', () => {
    it('should deliver the transport data', () => {
      const ip = makeIPv4(B);
      const datagram = makeDatagram(1);

      const actions = ip.onReceive(originate(datagram), { previous: R });

      expect(actions).toEqual([{
        kind: NETWORK_ACTION.RECEIVE,
        data: datagram,
      }]);
    });

    it('should deliver regardless of TTL, since only routers check it', () => {
      const ip = makeIPv4(B);
      const packet = {
        ...originate(makeDatagram(1)),
        ttl: 1,
      };

      const actions = ip.onReceive(packet, { previous: R });

      expect(kinds(actions)).toEqual([NETWORK_ACTION.RECEIVE]);
    });

    it('should deliver every datagram from the same source', () => {
      const sender = makeIPv4(A);
      const ip = makeIPv4(B);

      // same length on purpose: they only differ by identification
      const packets = [1, 2, 3].map((id) => originate(makeDatagram(id), sender));

      const actions = receiveAll(ip, packets);

      expect(kinds(actions)).toEqual(Array(3).fill(NETWORK_ACTION.RECEIVE));
    });

    it('should deliver a duplicate datagram again, leaving deduplication to the transport', () => {
      const ip = makeIPv4(B);
      const packet = originate(makeDatagram(1));

      const actions = receiveAll(ip, [packet, packet]);

      expect(kinds(actions)).toEqual([NETWORK_ACTION.RECEIVE, NETWORK_ACTION.RECEIVE]);
    });
  });

  describe('end to end', () => {
    it('should carry a datagram from source through a router to the destination', () => {
      const source = makeIPv4(A, makeRouting(R));
      const router = makeIPv4(R, makeRouting(B));
      const destination = makeIPv4(B);
      const datagram = makeDatagram(1);

      const [sent] = source.onSend(datagram);
      const [toRouter] = source.onRoute(sent.data as IPv4Packet, {
        previous: null,
        topology: TOPOLOGY,
      });
      const [routed] = router.onReceive(toRouter.data as IPv4Packet, { previous: A });
      const [toDestination] = router.onRoute(routed.data as IPv4Packet, {
        previous: A,
        topology: TOPOLOGY,
      });
      const delivered = destination.onReceive(toDestination.data as IPv4Packet, { previous: R });

      expect(toRouter).toMatchObject({ next: R });
      expect(toDestination).toMatchObject({
        next: B,
        data: { ttl: TTL - 1 },
      });
      expect(delivered).toEqual([{
        kind: NETWORK_ACTION.RECEIVE,
        data: datagram,
      }]);
    });
  });
});
