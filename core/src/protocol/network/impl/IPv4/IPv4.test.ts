import {
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { IPv4 } from '@netsim/core/protocol/network/impl/IPv4/IPv4';
import { IPV4_HEADER_LENGTH } from '@netsim/core/protocol/network/impl/IPv4/IPv4.constants';
import type { IPv4Packet } from '@netsim/core/protocol/network/impl/IPv4/IPv4.packet';
import type {
  IPv4LowerBoundary,
  IPv4UpperBoundary,
} from '@netsim/core/protocol/network/impl/IPv4/IPv4.services';
import type {
  Protocol,
  Service,
} from '@netsim/core/protocol/Protocol';
import { UDP_HEADER_LENGTH } from '@netsim/core/protocol/transport/impl/UDP/UDP.constants';
import type { UdpDatagram } from '@netsim/core/protocol/transport/impl/UDP/UDP.datagram';
import type { RoutingPolicy } from '@netsim/core/routing/RoutingPolicy';
import {
  PACKET_DROP_REASON,
  type RelativeSimulationEvent,
  SIMULATION_EVENT,
} from '@netsim/core/simulation/events/SimulationEvent';
import { ROUTING_DELAY } from '@netsim/core/simulation/simulation.constants';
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

// IPv4 only puts its neighbours into the events it returns, it never calls into them either
const UDP = { id: 'transport::udp' } as unknown as Protocol<Service, IPv4UpperBoundary>;
const TCP = { id: 'transport::tcp' } as unknown as Protocol<Service, IPv4UpperBoundary>;
const DATA_LINK = { id: 'data_link' } as unknown as Protocol<IPv4LowerBoundary, Service>;

// TODO: move the mocks to a shared file
function makeRouting(...nextHops: StatefulNode[]): RoutingPolicy {
  return { route: vi.fn(() => nextHops) };
}

function makeIPv4(host: StatefulNode, routing: RoutingPolicy = makeRouting(B), transport = UDP): IPv4 {
  const ip = new IPv4(host, {
    ttl: TTL,
    routing,
    topology: TOPOLOGY,
  });

  ip.above = transport;
  ip.below = DATA_LINK;

  return ip;
}

function makeDatagram(id: number, length = 64, source = A): UdpDatagram {
  return {
    source,
    destination: B,
    length: UDP_HEADER_LENGTH + length,
    data: {
      id,
      length,
    },
  };
}

// what the transport above asks IPv4 to carry
function makeRequest(datagram: UdpDatagram): IPv4UpperBoundary['request'] {
  return {
    data: datagram,
    context: {
      source: datagram.source,
      destination: datagram.destination,
      length: datagram.length,
    },
  };
}

// the packets IPv4 asks the data link to carry
function forwards(events: RelativeSimulationEvent[]): IPv4Packet[] {
  return events.flatMap((event) => (
    event.kind === SIMULATION_EVENT.REQUEST ? [event.data.request.data as IPv4Packet] : []
  ));
}

// The packet A's IPv4 builds for the given transport data
function originate(datagram: UdpDatagram, sender = makeIPv4(datagram.source)): IPv4Packet {
  const [packet] = forwards(sender.onRequest(makeRequest(datagram)));

  if (!packet) {
    throw Error('Expected the source to send its packet');
  }

  return packet;
}

function receive(ip: IPv4, packet: IPv4Packet, previous: StatefulNode = R): RelativeSimulationEvent[] {
  return ip.onIndication({
    data: packet,
    context: { previous },
  });
}

function receiveAll(ip: IPv4, packets: IPv4Packet[], previous: StatefulNode = R): RelativeSimulationEvent[] {
  return packets.flatMap((packet) => receive(ip, packet, previous));
}

function kinds(events: RelativeSimulationEvent[]) {
  return events.map((event) => event.kind);
}

describe('IPv4', () => {
  describe('requests from the transport', () => {
    it('should route the packet right away, without an incoming neighbour', () => {
      const routing = makeRouting(R);
      const ip = makeIPv4(A, routing);

      const events = ip.onRequest(makeRequest(makeDatagram(1)));

      expect(kinds(events)).toEqual([SIMULATION_EVENT.REQUEST]);
      expect(routing.route).toHaveBeenCalledWith(expect.objectContaining({ previous: null }));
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

    it('should name UDP as the protocol when UDP is above', () => {
      const packet = originate(makeDatagram(1), makeIPv4(A, makeRouting(B), UDP));

      expect(packet.protocol).toBe(UDP.id);
    });

    it('should name TCP as the protocol when TCP is above', () => {
      const packet = originate(makeDatagram(1), makeIPv4(A, makeRouting(B), TCP));

      expect(packet.protocol).toBe(TCP.id);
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

    it('should refuse to send without a data link below', () => {
      const ip = makeIPv4(A);

      ip.below = null;

      expect(() => ip.onRequest(makeRequest(makeDatagram(1)))).toThrow();
    });
  });

  describe('routing', () => {
    it('should ask the data link to carry the packet to the next hop the policy picks, after the routing delay', () => {
      const ip = makeIPv4(R, makeRouting(B));
      const packet = originate(makeDatagram(1));

      const events = receive(ip, packet, A);
      const [forwarded] = forwards(events);

      expect(events).toEqual([{
        kind: SIMULATION_EVENT.REQUEST,
        data: expect.objectContaining({
          protocol: DATA_LINK,
          request: {
            data: forwarded,
            context: {
              next: B,
              length: packet.length,
            },
          },
        }),
        eta: ROUTING_DELAY,
      }]);
    });

    it('should ask the policy with this host, the incoming neighbour, the destination, its own table and the topology', () => {
      const routing = makeRouting(B);
      const ip = makeIPv4(R, routing);
      const table = new Map([[B, new Map([[B, 1]])]]);

      ip.loadRoutingTable(table);

      receive(ip, originate(makeDatagram(1)), A);

      expect(routing.route).toHaveBeenCalledWith({
        host: R,
        previous: A,
        destination: B,
        table,
        topology: TOPOLOGY,
      });
    });

    it('should send a copy to every next hop the policy picks', () => {
      const ip = makeIPv4(R, makeRouting(A, B));

      const events = receive(ip, originate(makeDatagram(1)), A);

      expect(events.map((event) => (
        event.kind === SIMULATION_EVENT.REQUEST ? event.data.request.context : null
      ))).toEqual([
        expect.objectContaining({ next: A }),
        expect.objectContaining({ next: B }),
      ]);
    });

    it('should drop the packet when the policy finds no route', () => {
      const ip = makeIPv4(A, makeRouting());
      const datagram = makeDatagram(1);

      const events = ip.onRequest(makeRequest(datagram));

      expect(events).toEqual([{
        kind: SIMULATION_EVENT.DROP,
        data: {
          protocol: ip,
          data: expect.objectContaining({ data: datagram }),
          reason: PACKET_DROP_REASON.NO_ROUTE,
        },
        eta: 0,
      }]);
    });
  });

  describe('indications in transit', () => {
    it('should decrement TTL by one and route the packet on', () => {
      const ip = makeIPv4(R);
      const packet = originate(makeDatagram(1));

      const [forwarded] = forwards(receive(ip, packet, A));

      expect(forwarded).toEqual({
        ...packet,
        ttl: TTL - 1,
      });
    });

    it('should route away from the neighbour the packet came from', () => {
      const routing = makeRouting(B);
      const ip = makeIPv4(R, routing);

      receive(ip, originate(makeDatagram(1)), A);

      expect(routing.route).toHaveBeenCalledWith(expect.objectContaining({ previous: A }));
    });

    it('should not mutate the incoming packet', () => {
      const ip = makeIPv4(R);
      const packet = originate(makeDatagram(1));

      receive(ip, packet, A);

      expect(packet.ttl).toBe(TTL);
    });

    it('should still forward a packet that arrives with TTL 2', () => {
      const ip = makeIPv4(R);
      const packet = {
        ...originate(makeDatagram(1)),
        ttl: 2,
      };

      const [forwarded] = forwards(receive(ip, packet, A));

      expect(forwarded).toMatchObject({ ttl: 1 });
    });

    it('should drop a packet whose TTL runs out', () => {
      const ip = makeIPv4(R);
      const packet = {
        ...originate(makeDatagram(1)),
        ttl: 1,
      };

      const events = receive(ip, packet, A);

      expect(events).toEqual([{
        kind: SIMULATION_EVENT.DROP,
        data: {
          protocol: ip,
          data: packet,
          reason: PACKET_DROP_REASON.HOP_LIMIT,
        },
        eta: 0,
      }]);
    });
  });

  describe('indications at the destination', () => {
    it('should hand the transport data up, with the neighbour it came from', () => {
      const ip = makeIPv4(B);
      const datagram = makeDatagram(1);

      const events = receive(ip, originate(datagram), R);

      expect(events).toEqual([{
        kind: SIMULATION_EVENT.INDICATION,
        data: expect.objectContaining({
          protocol: UDP,
          indication: {
            data: datagram,
            context: { previous: R },
          },
        }),
        eta: 0,
      }]);
    });

    it('should deliver regardless of TTL, since only routers check it', () => {
      const ip = makeIPv4(B);
      const packet = {
        ...originate(makeDatagram(1)),
        ttl: 1,
      };

      expect(kinds(receive(ip, packet))).toEqual([SIMULATION_EVENT.INDICATION]);
    });

    it('should deliver every datagram from the same source', () => {
      const sender = makeIPv4(A);
      const ip = makeIPv4(B);

      // same length on purpose: they only differ by identification
      const packets = [1, 2, 3].map((id) => originate(makeDatagram(id), sender));

      expect(kinds(receiveAll(ip, packets))).toEqual(Array(3).fill(SIMULATION_EVENT.INDICATION));
    });

    it('should deliver a duplicate datagram again, leaving deduplication to the transport', () => {
      const ip = makeIPv4(B);
      const packet = originate(makeDatagram(1));

      expect(kinds(receiveAll(ip, [packet, packet]))).toEqual([
        SIMULATION_EVENT.INDICATION,
        SIMULATION_EVENT.INDICATION,
      ]);
    });

    it('should refuse to deliver without a transport above', () => {
      const ip = makeIPv4(B);

      ip.above = null;

      expect(() => receive(ip, originate(makeDatagram(1)))).toThrow();
    });
  });

  describe('end to end', () => {
    it('should carry a datagram from source through a router to the destination', () => {
      const source = makeIPv4(A, makeRouting(R));
      const router = makeIPv4(R, makeRouting(B));
      const destination = makeIPv4(B);
      const datagram = makeDatagram(1);

      const toRouter = source.onRequest(makeRequest(datagram));
      const toDestination = receive(router, forwards(toRouter)[0], A);
      const delivered = receive(destination, forwards(toDestination)[0], R);

      expect(toRouter[0]).toMatchObject({ data: { request: { context: { next: R } } } });
      expect(toDestination[0]).toMatchObject({
        data: {
          request: {
            data: { ttl: TTL - 1 },
            context: { next: B },
          },
        },
      });
      expect(delivered).toEqual([expect.objectContaining({
        kind: SIMULATION_EVENT.INDICATION,
        data: expect.objectContaining({ indication: expect.objectContaining({ data: datagram }) }),
      })]);
    });
  });
});
