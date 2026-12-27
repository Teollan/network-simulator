import {
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { NODE_TYPE } from '@netsim/core/network/node/Node.constants';
import { X25 } from '@netsim/core/protocol/network/impl/X.25/X25';
import {
  PTI,
  PTI_MASK,
  X25_HEADER_LENGTH,
} from '@netsim/core/protocol/network/impl/X.25/X25.constants';
import type { X25Packet } from '@netsim/core/protocol/network/impl/X.25/X25.packet';
import type {
  X25LowerBoundary,
  X25UpperBoundary,
} from '@netsim/core/protocol/network/impl/X.25/X25.services';
import type {
  Protocol,
  Service,
} from '@netsim/core/protocol/Protocol';
import { UDP_HEADER_LENGTH } from '@netsim/core/protocol/transport/impl/UDP/UDP.constants';
import type { UdpDatagram } from '@netsim/core/protocol/transport/impl/UDP/UDP.datagram';
import type {
  RoutingOptions,
  RoutingPolicy,
} from '@netsim/core/routing/RoutingPolicy';
import {
  PACKET_DROP_REASON,
  type RelativeSimulationEvent,
  SIMULATION_EVENT,
} from '@netsim/core/simulation/events/SimulationEvent';
import { ROUTING_DELAY } from '@netsim/core/simulation/simulation.constants';
import type { StatefulNetwork } from '@netsim/core/simulation/state/StatefulNetwork';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';

// Spec for the X.25 packet layer (ITU-T X.25 (10/96), §4 and §5; state diagrams in Annex B):
// - a virtual call is opened on first use: Call Request, answered by Call Accepted (Figure B.2, p1 -> p2 -> p4)
// - the caller holds its data until the call is connected; the called side may talk right after accepting (p3 -> p4)
// - a virtual call is full duplex: the called side answers over the call it accepted, so the Call Request
//   carries the calling address next to the called one (address block, §5.2.1)
// - only call set-up packets carry addresses; the rest are switched by logical channel
// - a logical channel number only has meaning on one link, so a transit node keeps a circuit table
//   (incoming link, LCN) <-> (outgoing link, LCN) and consults routing for the Call Request only
// - every packet is modulo 8 (GFI, Table 5-1); Data is typed by bit 1 of the PTI alone (Table 5-2)
// Out of scope for now (see the todos): flow control, clearing, timers.
//
// Every test drives a single node. Packets from its neighbours are made by hand, on channel numbers the
// neighbour would have picked; replies on the node's own channels reuse the LCI the node put on its packets,
// so the tests never depend on how a node allocates channel numbers.

// Topology:
//
//   A ── R ── B
//        │ ╲  │
//        C   S
//
// A, B and C are workstations; R and S are routers. S is a detour from R to B.
const A = makeNode(1, 'A', NODE_TYPE.WORKSTATION);
const R = makeNode(2, 'R', NODE_TYPE.ROUTER);
const B = makeNode(3, 'B', NODE_TYPE.WORKSTATION);
const C = makeNode(4, 'C', NODE_TYPE.WORKSTATION);
const S = makeNode(5, 'S', NODE_TYPE.ROUTER);

const NODES = [A, R, B, C, S];

// X.25 only needs the topology to resolve an address into a node
const TOPOLOGY = {
  getNode: (id: number) => {
    const node = NODES.find((candidate) => candidate.id === id);

    if (!node) {
      throw new Error(`No node [${id}]`);
    }

    return node;
  },
} as unknown as StatefulNetwork;

function makeNode(id: number, label: string, type: StatefulNode['type']): StatefulNode {
  return {
    id,
    label,
    type,
  } as unknown as StatefulNode;
}

function makeRouting(next: StatefulNode | null) {
  return {
    route: vi.fn((_: RoutingOptions): StatefulNode[] => (next ? [next] : [])),
  } satisfies RoutingPolicy;
}

// X.25 only puts its neighbours into the events it returns, it never calls into them
const TRANSPORT = { id: 'transport' } as unknown as Protocol<Service, X25UpperBoundary>;
const DATA_LINK = { id: 'data_link' } as unknown as Protocol<X25LowerBoundary, Service>;

function makeX25(host: StatefulNode, routing: RoutingPolicy = makeRouting(R)): X25 {
  const x25 = new X25(host, {
    routing,
    topology: TOPOLOGY,
  });

  x25.above = TRANSPORT;
  x25.below = DATA_LINK;

  return x25;
}

function send(x25: X25, data: UdpDatagram): RelativeSimulationEvent[] {
  return x25.onRequest({
    data,
    context: {
      source: data.source,
      destination: data.destination,
      length: data.length,
    },
  });
}

// X.25 has no length field, so the data link reports how long the packet it delimited was
function lengthOf(packet: X25Packet): number {
  const address = packet.address ? 3 : 0; // address lengths octet and the two 8-bit addresses
  const data = packet.data ? (packet.data as UdpDatagram).length : 0;

  return X25_HEADER_LENGTH + address + data;
}

function receive(x25: X25, packet: X25Packet, from: StatefulNode): RelativeSimulationEvent[] {
  return x25.onIndication({
    data: packet,
    context: {
      previous: from,
      length: lengthOf(packet),
    },
  });
}

interface Sent {
  to: StatefulNode;
  packet: X25Packet;
  length: number; // what X.25 told the data link the packet is
}

// the packets X.25 asks the data link to carry, and to whom
function sent(events: RelativeSimulationEvent[]): Sent[] {
  return events.flatMap((event) => {
    if (event.kind !== SIMULATION_EVENT.REQUEST) {
      return [];
    }

    const { data, context } = event.data.request as X25LowerBoundary['request'];

    return [{
      to: context.next,
      packet: data,
      length: context.length,
    }];
  });
}

function packets(events: RelativeSimulationEvent[]): X25Packet[] {
  return sent(events).map(({ packet }) => packet);
}

// what X.25 hands up to its transport
function delivered(events: RelativeSimulationEvent[]): unknown[] {
  return events.flatMap((event) => (event.kind === SIMULATION_EVENT.INDICATION ? [event.data.indication.data] : []));
}

function makeDatagram(source: StatefulNode, destination: StatefulNode, id: number, length = 64): UdpDatagram {
  return {
    source,
    destination,
    length: UDP_HEADER_LENGTH + length,
    data: {
      id,
      length,
    },
  };
}

type Lci = Pick<X25Packet, 'lcgn' | 'lcn'>;

// A channel a neighbour picked on its link to the node under test
function channel(lcn: number): Lci {
  return {
    lcgn: 0x0,
    lcn,
  };
}

function lci({ lcgn, lcn }: Lci): string {
  return `${lcgn}:${lcn}`;
}

// Packets as a neighbour would send them

// route: the nodes the call went through so far, the caller first
function callRequest(on: Lci, called: StatefulNode, calling: StatefulNode, route = [calling]): X25Packet {
  return {
    gfi: 0x1,
    lcgn: on.lcgn,
    lcn: on.lcn,
    pti: PTI.CALL_REQUEST,
    address: {
      called: called.id,
      calling: calling.id,
    },
    facilities: { transit: route.map(({ id }) => id) },
  };
}

// header, address block (lengths octet and two addresses), facilities (length octet and one octet per node)
function callRequestLength(routeLength: number): number {
  return X25_HEADER_LENGTH + 3 + 1 + routeLength;
}

function callAccepted(on: Lci): X25Packet {
  return {
    gfi: 0x1,
    lcgn: on.lcgn,
    lcn: on.lcn,
    pti: PTI.CALL_ACCEPTED,
  };
}

function dataPacket(on: Lci, data: UdpDatagram): X25Packet {
  return {
    gfi: 0x1,
    lcgn: on.lcgn,
    lcn: on.lcn,
    pti: PTI.DATA,
    data,
  };
}

function isData(packet: X25Packet): boolean {
  return (packet.pti & PTI_MASK.DATA) === PTI.DATA;
}

function isCallRequest(packet: X25Packet): boolean {
  return packet.pti === PTI.CALL_REQUEST;
}

function isCallAccepted(packet: X25Packet): boolean {
  return packet.pti === PTI.CALL_ACCEPTED;
}

// The Call Request a node sends when its transport first sends to someone
function placeCall(x25: X25, data: UdpDatagram): X25Packet {
  const [request] = packets(send(x25, data));

  return request;
}

// R switching A's call to B: A picked channel 1 on A - R, R picked the returned channel on R - B
function switchCall(r: X25): Lci {
  const [request] = packets(receive(r, callRequest(channel(1), B, A), A));

  receive(r, callAccepted(request), B);

  return request;
}

describe('X.25 packet layer', () => {
  describe('calling', () => {
    it('should open a call with a Call Request to the next hop before any data', () => {
      const a = makeX25(A);

      const actions = send(a, makeDatagram(A, B, 1));

      expect(sent(actions)).toHaveLength(1);
      expect(sent(actions)[0].to).toBe(R);
      expect(sent(actions)[0].packet.pti).toBe(PTI.CALL_REQUEST);
    });

    it('should route the Call Request towards the destination', () => {
      const routing = makeRouting(R);
      const a = makeX25(A, routing);
      const table = new Map([[B, new Map([[R, 1]])]]);

      a.loadRoutingTable(table);

      send(a, makeDatagram(A, B, 1));

      expect(routing.route).toHaveBeenCalledWith(expect.objectContaining({
        host: A,
        destination: B,
        table,
      }));
    });

    it('should name the destination as the called address and itself as the calling one', () => {
      const request = placeCall(makeX25(A), makeDatagram(A, B, 1));

      expect(request.address).toEqual({
        called: B.id,
        calling: A.id,
      });
    });

    it('should hold data until the call is connected', () => {
      const a = makeX25(A);

      placeCall(a, makeDatagram(A, B, 1));

      expect(send(a, makeDatagram(A, B, 2))).toEqual([]);
      expect(send(a, makeDatagram(A, B, 3))).toEqual([]);
    });

    it('should send the held data in order on the call\'s channel once it is connected', () => {
      const a = makeX25(A);
      const datagrams = [1, 2, 3].map((id) => makeDatagram(A, B, id));

      const request = placeCall(a, datagrams[0]);

      send(a, datagrams[1]);
      send(a, datagrams[2]);

      const released = sent(receive(a, callAccepted(request), R));

      expect(released.map(({ to }) => to)).toEqual([R, R, R]);
      expect(released.every(({ packet }) => isData(packet))).toBe(true);
      expect(released.map(({ packet }) => lci(packet))).toEqual([lci(request), lci(request), lci(request)]);
      expect(released.map(({ packet }) => packet.data)).toEqual(datagrams);
    });

    it('should send data straight away on a connected call', () => {
      const a = makeX25(A);
      const datagram = makeDatagram(A, B, 2);

      const request = placeCall(a, makeDatagram(A, B, 1));

      receive(a, callAccepted(request), R);

      const actions = sent(send(a, datagram));

      expect(actions).toHaveLength(1);
      expect(actions[0].to).toBe(R);
      expect(isData(actions[0].packet)).toBe(true);
      expect(lci(actions[0].packet)).toBe(lci(request));
      expect(actions[0].packet.data).toBe(datagram);
    });

    it('should open only one call per destination', () => {
      const routing = makeRouting(R);
      const a = makeX25(A, routing);

      const request = placeCall(a, makeDatagram(A, B, 1));
      const beforeConnected = packets(send(a, makeDatagram(A, B, 2)));

      receive(a, callAccepted(request), R);
      const afterConnected = packets(send(a, makeDatagram(A, B, 3)));

      expect([...beforeConnected, ...afterConnected].filter(isCallRequest)).toEqual([]);
      expect(routing.route).toHaveBeenCalledTimes(1);
    });

    it('should open a separate call on its own channel for each destination', () => {
      const a = makeX25(A);

      const toB = placeCall(a, makeDatagram(A, B, 1));
      const toC = placeCall(a, makeDatagram(A, C, 2));

      expect(isCallRequest(toC)).toBe(true);
      expect(toC.address?.called).toBe(C.id);
      expect(lci(toC)).not.toBe(lci(toB));
    });

    it('should release only the data of the call that got connected', () => {
      const a = makeX25(A);
      const forB = makeDatagram(A, B, 1);

      const toB = placeCall(a, forB);

      placeCall(a, makeDatagram(A, C, 2));

      const released = packets(receive(a, callAccepted(toB), R));

      expect(released.map((packet) => packet.data)).toEqual([forB]);
    });

    it('should deliver data that comes back on its call to its transport', () => {
      const a = makeX25(A);
      const reply = makeDatagram(B, A, 2);

      const request = placeCall(a, makeDatagram(A, B, 1));

      receive(a, callAccepted(request), R);

      expect(delivered(receive(a, dataPacket(request, reply), R))).toEqual([reply]);
    });

    it('should drop a Call Request it has no route for', () => {
      const a = makeX25(A, makeRouting(null));

      const actions = send(a, makeDatagram(A, B, 1));

      expect(actions).toHaveLength(1);
      expect(actions[0]).toMatchObject({
        kind: SIMULATION_EVENT.DROP,
        data: { reason: PACKET_DROP_REASON.NO_ROUTE },
      });
    });
  });

  describe('being called', () => {
    it('should accept a call addressed to it on the channel it came in on', () => {
      const b = makeX25(B);

      const actions = sent(receive(b, callRequest(channel(1), B, A), R));

      expect(actions).toHaveLength(1);
      expect(actions[0].to).toBe(R);
      expect(isCallAccepted(actions[0].packet)).toBe(true);
      expect(lci(actions[0].packet)).toBe(lci(channel(1)));
    });

    it('should not deliver anything to its transport on call set-up', () => {
      const b = makeX25(B);

      expect(delivered(receive(b, callRequest(channel(1), B, A), R))).toEqual([]);
    });

    it('should deliver the data of an accepted call to its transport in order', () => {
      const b = makeX25(B);
      const datagrams = [1, 2, 3].map((id) => makeDatagram(A, B, id));

      receive(b, callRequest(channel(1), B, A), R);

      const received = datagrams.flatMap((datagram) => delivered(receive(b, dataPacket(channel(1), datagram), R)));

      expect(received).toEqual(datagrams);
    });

    it('should talk over the call it accepted right away, without opening its own', () => {
      const routing = makeRouting(R);
      const b = makeX25(B, routing);
      const reply = makeDatagram(B, A, 2);

      receive(b, callRequest(channel(1), B, A), R);
      routing.route.mockClear();

      const actions = sent(send(b, reply));

      expect(actions).toHaveLength(1);
      expect(actions[0].to).toBe(R);
      expect(isData(actions[0].packet)).toBe(true);
      expect(lci(actions[0].packet)).toBe(lci(channel(1)));
      expect(actions[0].packet.data).toBe(reply);
      expect(routing.route).not.toHaveBeenCalled();
    });

    it('should tell apart calls on the same channel number over different links', () => {
      const b = makeX25(B);
      const fromA = makeDatagram(A, B, 1);
      const fromC = makeDatagram(C, B, 2);

      receive(b, callRequest(channel(1), B, A), R);
      receive(b, callRequest(channel(1), B, C), S);

      expect(delivered(receive(b, dataPacket(channel(1), fromA), R))).toEqual([fromA]);
      expect(delivered(receive(b, dataPacket(channel(1), fromC), S))).toEqual([fromC]);

      expect(sent(send(b, makeDatagram(B, A, 3))).map(({ to }) => to)).toEqual([R]);
      expect(sent(send(b, makeDatagram(B, C, 4))).map(({ to }) => to)).toEqual([S]);
    });
  });

  describe('switching', () => {
    it('should pass a Call Request for someone else on to the next hop towards the called address', () => {
      const routing = makeRouting(B);
      const r = makeX25(R, routing);

      const actions = sent(receive(r, callRequest(channel(1), B, A), A));

      expect(actions).toHaveLength(1);
      expect(actions[0].to).toBe(B);
      expect(isCallRequest(actions[0].packet)).toBe(true);
      expect(actions[0].packet.address).toEqual({
        called: B.id,
        calling: A.id,
      });
      expect(routing.route).toHaveBeenCalledWith(expect.objectContaining({
        host: R,
        previous: A,
        destination: B,
      }));
    });

    it('should neither accept nor deliver a call for someone else', () => {
      const r = makeX25(R, makeRouting(B));

      const actions = receive(r, callRequest(channel(1), B, A), A);

      expect(sent(actions).filter(({ to }) => to === A)).toEqual([]);
      expect(delivered(actions)).toEqual([]);
    });

    it('should relay Call Accepted back to the caller on the caller\'s channel', () => {
      const r = makeX25(R, makeRouting(B));

      const [request] = packets(receive(r, callRequest(channel(1), B, A), A));
      const actions = sent(receive(r, callAccepted(request), B));

      expect(actions).toHaveLength(1);
      expect(actions[0].to).toBe(A);
      expect(isCallAccepted(actions[0].packet)).toBe(true);
      expect(lci(actions[0].packet)).toBe(lci(channel(1)));
    });

    it('should switch data from the caller onto the callee\'s channel', () => {
      const r = makeX25(R, makeRouting(B));
      const datagram = makeDatagram(A, B, 1);

      const downstream = switchCall(r);
      const actions = sent(receive(r, dataPacket(channel(1), datagram), A));

      expect(actions).toHaveLength(1);
      expect(actions[0].to).toBe(B);
      expect(isData(actions[0].packet)).toBe(true);
      expect(lci(actions[0].packet)).toBe(lci(downstream));
      expect(actions[0].packet.data).toBe(datagram);
    });

    it('should switch data from the callee onto the caller\'s channel', () => {
      const r = makeX25(R, makeRouting(B));
      const datagram = makeDatagram(B, A, 2);

      const downstream = switchCall(r);
      const actions = sent(receive(r, dataPacket(downstream, datagram), B));

      expect(actions).toHaveLength(1);
      expect(actions[0].to).toBe(A);
      expect(isData(actions[0].packet)).toBe(true);
      expect(lci(actions[0].packet)).toBe(lci(channel(1)));
      expect(actions[0].packet.data).toBe(datagram);
    });

    it('should pass switched data on with the length it arrived with', () => {
      const r = makeX25(R, makeRouting(B));
      const datagram = makeDatagram(A, B, 1, 100);
      const packet = dataPacket(channel(1), datagram);

      switchCall(r);

      const [switched] = sent(receive(r, packet, A));

      expect(switched.length).toBe(lengthOf(packet));
    });

    it('should not deliver switched data to its own transport', () => {
      const r = makeX25(R, makeRouting(B));

      const downstream = switchCall(r);

      expect(delivered(receive(r, dataPacket(channel(1), makeDatagram(A, B, 1)), A))).toEqual([]);
      expect(delivered(receive(r, dataPacket(downstream, makeDatagram(B, A, 2)), B))).toEqual([]);
    });

    it('should consult routing for the Call Request only', () => {
      const routing = makeRouting(B);
      const r = makeX25(R, routing);

      const downstream = switchCall(r);

      routing.route.mockClear();

      receive(r, dataPacket(channel(1), makeDatagram(A, B, 1)), A);
      receive(r, dataPacket(downstream, makeDatagram(B, A, 2)), B);

      expect(routing.route).not.toHaveBeenCalled();
    });

    it('should keep the data on its circuit when the routes change', () => {
      const routing = makeRouting(B);
      const r = makeX25(R, routing);

      switchCall(r);
      routing.route.mockReturnValue([S]);

      const actions = sent(receive(r, dataPacket(channel(1), makeDatagram(A, B, 1)), A));

      expect(actions.map(({ to }) => to)).toEqual([B]);
    });

    it('should set up a new call along the new route', () => {
      const routing = makeRouting(B);
      const r = makeX25(R, routing);

      switchCall(r);
      routing.route.mockReturnValue([S]);

      const actions = sent(receive(r, callRequest(channel(1), B, C), C));

      expect(actions.map(({ to }) => to)).toEqual([S]);
      expect(isCallRequest(actions[0].packet)).toBe(true);
    });

    it('should keep two calls over the same link apart, even on the same incoming channel number', () => {
      const r = makeX25(R, makeRouting(B));

      // A and C both picked channel 1, each on its own link to R
      const [fromA] = packets(receive(r, callRequest(channel(1), B, A), A));
      const [fromC] = packets(receive(r, callRequest(channel(1), B, C), C));

      expect(lci(fromA)).not.toBe(lci(fromC));

      expect(sent(receive(r, callAccepted(fromC), B)).map(({ to }) => to)).toEqual([C]);
      expect(sent(receive(r, callAccepted(fromA), B)).map(({ to }) => to)).toEqual([A]);

      expect(sent(receive(r, dataPacket(fromA, makeDatagram(B, A, 1)), B)).map(({ to }) => to)).toEqual([A]);
      expect(sent(receive(r, dataPacket(fromC, makeDatagram(B, C, 2)), B)).map(({ to }) => to)).toEqual([C]);

      const toB = [
        ...packets(receive(r, dataPacket(channel(1), makeDatagram(A, B, 3)), A)),
        ...packets(receive(r, dataPacket(channel(1), makeDatagram(C, B, 4)), C)),
      ];

      expect(toB.map(lci)).toEqual([lci(fromA), lci(fromC)]);
    });

    it('should drop a Call Request it has no route for', () => {
      const r = makeX25(R, makeRouting(null));

      const actions = receive(r, callRequest(channel(1), B, A), A);

      expect(actions).toHaveLength(1);
      expect(actions[0]).toMatchObject({
        kind: SIMULATION_EVENT.DROP,
        data: { reason: PACKET_DROP_REASON.NO_ROUTE },
      });
    });

    // X.25 has no hop limit, so a Call Request that routing sent around a cycle would come back as a new call on a new
    // channel and go around again, forever. Routing steers clear of the nodes the call went through, so this only
    // catches a policy that does not: the route the Call Request carries shows it was here already
    it('should drop a Call Request that comes back around a loop instead of switching the call again', () => {
      const routing = makeRouting(S);
      const r = makeX25(R, routing);

      receive(r, callRequest(channel(1), B, A), A); // switched on towards S

      routing.route.mockClear();

      // S routes it back: the same call, on a channel S picked on its own line to R
      const events = receive(r, callRequest(channel(7), B, A, [A, R, S]), S);

      expect(packets(events).filter(isCallRequest)).toEqual([]);
      expect(routing.route).not.toHaveBeenCalled();
      expect(events.map(({ kind }) => kind)).toEqual([SIMULATION_EVENT.DROP]);
    });

    it('should drop its own Call Request when routing brings it back', () => {
      const routing = makeRouting(R);
      const a = makeX25(A, routing);

      placeCall(a, makeDatagram(A, B, 1));
      routing.route.mockClear();

      const events = receive(a, callRequest(channel(7), B, A, [A, R]), R);

      expect(packets(events)).toEqual([]);
      expect(routing.route).not.toHaveBeenCalled();
      expect(events).toMatchObject([{
        kind: SIMULATION_EVENT.DROP,
        data: { reason: PACKET_DROP_REASON.LOOP },
      }]);
    });
  });

  describe('route recording', () => {
    it('should list itself as the first node a call it places goes through', () => {
      const request = placeCall(makeX25(A), makeDatagram(A, B, 1));

      expect(request.facilities).toEqual({ transit: [A.id] });
    });

    it('should add itself to the route of a call it switches', () => {
      const r = makeX25(R, makeRouting(B));

      const [forwarded] = packets(receive(r, callRequest(channel(1), B, A, [A, S]), S));

      expect(forwarded.facilities).toEqual({ transit: [A.id, S.id, R.id] });
    });

    it('should keep a call away from every node it already went through', () => {
      const routing = makeRouting(B);
      const r = makeX25(R, routing);

      receive(r, callRequest(channel(1), B, A, [A, S]), S);

      expect(routing.route).toHaveBeenCalledWith(expect.objectContaining({
        exclude: expect.arrayContaining([A, S]),
      }));
    });

    it('should count the route in a Call Request\'s length, one octet per node', () => {
      const r = makeX25(R, makeRouting(B));

      const [placed] = sent(send(makeX25(A), makeDatagram(A, B, 1)));
      const [switched] = sent(receive(r, callRequest(channel(1), B, A, [A, S]), S));

      expect(placed.length).toBe(callRequestLength(1));
      expect(switched.length).toBe(callRequestLength(3));
    });
  });

  describe('logical channels', () => {
    // Both ends of a link pick a channel for a new call before either hears of the other's call,
    // so they must draw from different ends of the range (Annex B: avoids p5, call collision)
    it('should not pick the same channel from both ends of a link between two hosts', () => {
      const a = makeX25(A, makeRouting(R));
      const r = makeX25(R, makeRouting(A));

      const fromA = placeCall(a, makeDatagram(A, R, 1));
      const fromR = placeCall(r, makeDatagram(R, A, 2));

      expect(lci(fromA)).not.toBe(lci(fromR));
    });

    it('should not pick the same channel from both ends of a link between a switch and a host', () => {
      const r = makeX25(R, makeRouting(B));
      const b = makeX25(B, makeRouting(R));

      const [fromR] = packets(receive(r, callRequest(channel(1), B, A), A));
      const fromB = placeCall(b, makeDatagram(B, A, 2));

      expect(lci(fromR)).not.toBe(lci(fromB));
    });

    it('should accept a call from the other end while its own call over the same link is pending', () => {
      const b = makeX25(B, makeRouting(R));
      const fromA = makeDatagram(A, B, 3);

      const own = placeCall(b, makeDatagram(B, C, 1));
      const other = lci(own) === lci(channel(1)) ? channel(2) : channel(1);

      const accepted = packets(receive(b, callRequest(other, B, A), R));

      expect(accepted.map(isCallAccepted)).toEqual([true]);
      expect(lci(accepted[0])).toBe(lci(other));
      expect(delivered(receive(b, dataPacket(other, fromA), R))).toEqual([fromA]);
    });
  });

  describe('packet format', () => {
    // Everything A sends calling B and B sends being called, with one datagram each way
    function exchange(): X25Packet[] {
      const a = makeX25(A);
      const b = makeX25(B);

      const request = placeCall(a, makeDatagram(A, B, 1, 100));
      const fromA = packets(receive(a, callAccepted(request), R));
      const fromB = [
        ...packets(receive(b, callRequest(channel(1), B, A), R)),
        ...packets(send(b, makeDatagram(B, A, 2, 10))),
      ];

      return [request, ...fromA, ...fromB];
    }

    it('should mark every packet as modulo 8 in the GFI', () => {
      const all = exchange();

      expect(all).toHaveLength(4);

      for (const packet of all) {
        expect(packet.gfi & 0x3).toBe(0x1);
      }
    });

    it('should type Data packets by bit 1 of the PTI', () => {
      const data = exchange().filter((packet) => packet.data);

      expect(data).toHaveLength(2);
      expect(data.every(isData)).toBe(true);
    });

    it('should carry no transport data in call set-up packets', () => {
      const setup = exchange().filter((packet) => isCallRequest(packet) || isCallAccepted(packet));

      expect(setup).toHaveLength(2);
      expect(setup.map((packet) => packet.data)).toEqual([undefined, undefined]);
    });

    it('should count the 3 B header in a Data packet\'s length', () => {
      const a = makeX25(A);
      const datagram = makeDatagram(A, B, 1, 100);

      const request = placeCall(a, datagram);
      const [data] = sent(receive(a, callAccepted(request), R));

      expect(X25_HEADER_LENGTH).toBe(3);
      expect(data.length).toBe(X25_HEADER_LENGTH + datagram.length);
    });

    it('should count the address block in a Call Request\'s length', () => {
      const [request] = sent(send(makeX25(A), makeDatagram(A, B, 1)));

      expect(request.length).toBeGreaterThan(X25_HEADER_LENGTH);
    });

    it('should count at least the header in a Call Accepted\'s length', () => {
      const [accepted] = sent(receive(makeX25(B), callRequest(channel(1), B, A), R));

      expect(accepted.length).toBeGreaterThanOrEqual(X25_HEADER_LENGTH);
    });
  });

  describe('boundaries', () => {
    it('should ask the data link to carry every packet to the neighbour, after the routing delay', () => {
      const events = send(makeX25(A), makeDatagram(A, B, 1));
      const [{ packet, length }] = sent(events);

      expect(events).toEqual([{
        kind: SIMULATION_EVENT.REQUEST,
        data: expect.objectContaining({
          protocol: DATA_LINK,
          request: {
            data: packet,
            context: {
              next: R,
              length,
            },
          },
        }),
        eta: ROUTING_DELAY,
      }]);
    });

    it('should hand delivered data up to the transport, with the neighbour it came from', () => {
      const b = makeX25(B);
      const datagram = makeDatagram(A, B, 1);

      receive(b, callRequest(channel(1), B, A), R);

      expect(receive(b, dataPacket(channel(1), datagram), R)).toEqual([{
        kind: SIMULATION_EVENT.INDICATION,
        data: expect.objectContaining({
          protocol: TRANSPORT,
          indication: {
            data: datagram,
            context: { previous: R },
          },
        }),
        eta: 0,
      }]);
    });

    it('should report a call it cannot route as its own drop', () => {
      const a = makeX25(A, makeRouting(null));

      expect(send(a, makeDatagram(A, B, 1))).toEqual([{
        kind: SIMULATION_EVENT.DROP,
        data: {
          protocol: a,
          data: expect.objectContaining({
            address: {
              called: B.id,
              calling: A.id,
            },
          }),
          reason: PACKET_DROP_REASON.NO_ROUTE,
        },
        eta: 0,
      }]);
    });

    it('should refuse to send without a data link below', () => {
      const a = makeX25(A);

      a.below = null;

      expect(() => send(a, makeDatagram(A, B, 1))).toThrow();
    });

    it('should refuse to deliver without a transport above', () => {
      const b = makeX25(B);

      receive(b, callRequest(channel(1), B, A), R);
      b.above = null;

      expect(() => receive(b, dataPacket(channel(1), makeDatagram(A, B, 1)), R)).toThrow();
    });
  });

  describe('flow control', () => {
    it.todo('should number Data packets P(S) = 0, 1, 2, ... modulo 8 on each channel');
    it.todo('should stop at the window edge (default W = 2) until P(R) moves it on');
    it.todo('should acknowledge received Data with P(R), in an RR or piggybacked on Data');
    it.todo('should stop sending on RNR and resume on RR');
    it.todo('should refuse transport data over the 128 B maximum user data field, or split it with the M bit');
  });

  describe('call clearing', () => {
    it.todo('should clear a call with Clear Request / Clear Confirmation and free its channel on every link');
    it.todo('should clear a call it cannot route instead of dropping the Call Request silently');
    it.todo('should give up on a Call Request unanswered within T21');
  });
});
