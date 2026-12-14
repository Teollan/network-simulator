import {
  describe,
  expect,
  it,
} from 'vitest';
import {
  LINK_MEDIUM,
  LINK_TYPE,
  type LinkType,
} from '@netsim/core/network/Link';
import type { BufferSize } from '@netsim/core/network/node/Node.typedefs';
import { Ethernet2 } from '@netsim/core/protocol/data-link/impl/Ethernet2/Ethernet2';
import {
  ETHERNET2_FCS_LENGTH,
  ETHERNET2_HEADER_LENGTH,
  ETHERNET2_MAX_PAYLOAD_LENGTH,
  ETHERNET2_MIN_PAYLOAD_LENGTH,
} from '@netsim/core/protocol/data-link/impl/Ethernet2/Ethernet2.constants';
import type { Ethernet2Frame } from '@netsim/core/protocol/data-link/impl/Ethernet2/Ethernet2.frame';
import { getEthernet2FrameLength } from '@netsim/core/protocol/data-link/impl/Ethernet2/Ethernet2.helpers';
import type { Ethernet2UpperBoundary } from '@netsim/core/protocol/data-link/impl/Ethernet2/Ethernet2.services';
import type { Transmission } from '@netsim/core/protocol/physical/Transmission';
import type {
  Protocol,
  Service,
} from '@netsim/core/protocol/Protocol';
import {
  PACKET_DROP_REASON,
  type RelativeSimulationEvent,
  SIMULATION_EVENT,
} from '@netsim/core/simulation/events/SimulationEvent';
import { TURNAROUND_DELAY } from '@netsim/core/simulation/simulation.constants';
import { makeStatefulLink } from '@netsim/core/simulation/state/StatefulLink';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';

// Spec for the Ethernet II (DIX) data link:
// - a frame is a 14 B header (two MAC addresses, EtherType), the payload padded to at least 46 B and a 4 B FCS,
//   so 64 to 1518 B; a packet over 1500 B does not fit
// - one first-in, first-out buffer per outgoing line, sized by the node (with per-neighbour overrides);
//   a packet arriving at a full buffer is dropped
// - a line carries one frame at a time per direction; a sender that listens first defers to a busy line
// - on a half-duplex line the other end gets its turn after each frame, paying the turnaround
// - best effort: a corrupted frame is dropped silently, nothing is acknowledged or retransmitted
//
// The physical layer is simulation events: a frame goes out as a PHYSICAL_TX_START carrying a transmission,
// comes in at the far end as an indication, and the line frees up when the transmission's line timer fires.

const BUFFER_SIZE = 4;

// Ethernet II only puts the network layer into the events it returns, it never calls into it
const NETWORK = { id: 'network' } as unknown as Protocol<Service, Ethernet2UpperBoundary>;

interface Node {
  node: StatefulNode;
  ethernet: Ethernet2;
}

// Two nodes on one line, each running Ethernet II, plus C, which is not connected to either
function makeLine(type: LinkType = LINK_TYPE.FULL_DUPLEX, bufferSize: BufferSize = { default: BUFFER_SIZE }) {
  const link = makeStatefulLink({
    id: 1,
    sourceId: 1,
    targetId: 2,
    type,
    medium: LINK_MEDIUM.GROUND,
    weight: 1,
    bitErrorRate: 0,
  });

  const makeNode = (id: number): Node => {
    const node = {
      id,
      bufferSize,
      getLinkTo: (peer: StatefulNode) => {
        if (peer.id !== 1 && peer.id !== 2) {
          throw Error('Nodes are not connected!');
        }

        return link.getProxy(node);
      },
    } as unknown as StatefulNode;

    const ethernet = new Ethernet2(node);

    ethernet.above = NETWORK;
    // where Ethernet II finds its peer's instance until nodes hold the new protocols
    (node as unknown as { dataLinkProtocol: Ethernet2 }).dataLinkProtocol = ethernet;

    return {
      node,
      ethernet,
    };
  };

  const A = makeNode(1);
  const B = makeNode(2);
  const C = { id: 3 } as StatefulNode;

  return {
    A,
    B,
    C,
    isBusy: (from: Node, to: Node) => from.node.getLinkTo(to.node).isBusy,
  };
}

// Ethernet II never looks inside a packet, it only hears its length from the layer above
interface Packet {
  length: number;
}

function makePacket(length = 100): Packet {
  return { length };
}

function send(from: Node, to: Node, packet: Packet): RelativeSimulationEvent[] {
  return from.ethernet.onRequest({
    data: packet,
    context: {
      next: to.node,
      length: packet.length,
    },
  });
}

// the frames put on the line, with how long after the event each one starts
function transmissions(events: RelativeSimulationEvent[]): { transmission: Transmission;
  delay: number }[] {
  return events.flatMap((event) => (
    event.kind === SIMULATION_EVENT.PHYSICAL_TX_START
      ? [{
        transmission: event.data.transmission,
        delay: event.eta,
      }]
      : []
  ));
}

function frameOf({ frame }: Transmission): Ethernet2Frame<Packet> {
  return frame as Ethernet2Frame<Packet>;
}

// Queues the packets on from's line to to: the first one goes straight onto the idle line
function sendAll(from: Node, to: Node, ...packets: Packet[]) {
  return transmissions(packets.flatMap((packet) => send(from, to, packet)));
}

// The transmission Ethernet II puts on the line for a packet
function transmissionOf(from: Node, to: Node, packet: Packet): Transmission {
  const [{ transmission }] = sendAll(from, to, packet);

  return transmission;
}

// the physical layer telling the transmission's sender the line is free again
function clear(transmission: Transmission): RelativeSimulationEvent[] {
  return transmission.sender.onTimer!(transmission.lineTimerId);
}

// the physical layer handing the transmission's frame to the far end
function arrive(transmission: Transmission, corrupted = transmission.corrupted): RelativeSimulationEvent[] {
  return transmission.receiver.onIndication({
    data: transmission.frame,
    context: {
      previous: transmission.source,
      length: transmission.length,
      corrupted,
    },
  });
}

describe('Ethernet II', () => {
  describe('frame length', () => {
    it('should use the DIX header and FCS sizes', () => {
      expect(ETHERNET2_HEADER_LENGTH).toBe(14);
      expect(ETHERNET2_FCS_LENGTH).toBe(4);
      expect(ETHERNET2_MIN_PAYLOAD_LENGTH).toBe(46);
      expect(ETHERNET2_MAX_PAYLOAD_LENGTH).toBe(1500);
    });

    it('should add the header and the FCS to the payload', () => {
      expect(getEthernet2FrameLength(100)).toBe(14 + 100 + 4);
    });

    it.each([0, 40, 46])('should pad a %i B payload to the 64 B minimum frame', (payload) => {
      expect(getEthernet2FrameLength(payload)).toBe(64);
    });

    it('should not pad a payload just over the minimum', () => {
      expect(getEthernet2FrameLength(47)).toBe(65);
    });

    it('should top out at 1518 B for a full payload', () => {
      expect(getEthernet2FrameLength(1500)).toBe(1518);
    });
  });

  describe('framing', () => {
    it('should address the frame from this node to the next hop', () => {
      const { A, B } = makeLine();

      const frame = frameOf(transmissionOf(A, B, makePacket()));

      expect(frame.source).toBe(A.node);
      expect(frame.destination).toBe(B.node);
    });

    it('should carry the packet unchanged', () => {
      const { A, B } = makeLine();
      const packet = makePacket();

      expect(frameOf(transmissionOf(A, B, packet)).data).toBe(packet);
    });

    it.each([1, 40, 100, 1500])('should size the transmission of a %i B packet\'s frame', (length) => {
      const { A, B } = makeLine();

      expect(transmissionOf(A, B, makePacket(length)).length).toBe(getEthernet2FrameLength(length));
    });

    it('should send frames intact', () => {
      const { A, B } = makeLine();

      expect(transmissionOf(A, B, makePacket()).corrupted).toBe(false);
    });

    it('should send from itself to the peer\'s Ethernet II', () => {
      const { A, B } = makeLine();

      const transmission = transmissionOf(A, B, makePacket());

      expect(transmission).toMatchObject({
        sender: A.ethernet,
        receiver: B.ethernet,
        source: A.node,
        destination: B.node,
      });
    });

    it('should refuse a packet over the 1500 B payload', () => {
      const { A, B } = makeLine(LINK_TYPE.FULL_DUPLEX, { default: Infinity });

      expect(() => send(A, B, makePacket(1500))).not.toThrow();
      expect(() => send(A, B, makePacket(1501))).toThrow();
    });
  });

  describe('queueing', () => {
    it('should put the frame on an idle line right away', () => {
      const { A, B } = makeLine();

      const events = send(A, B, makePacket());

      expect(events.map(({ kind }) => kind)).toEqual([SIMULATION_EVENT.PHYSICAL_TX_START]);
      expect(events[0].eta).toBe(0);
      expect(A.ethernet.getQueueLength(B.node)).toBe(0);
    });

    it('should count the frames waiting behind the one on the line', () => {
      const { A, B } = makeLine();

      sendAll(A, B, makePacket(), makePacket(), makePacket());

      expect(A.ethernet.getQueueLength(B.node)).toBe(2);
      expect(B.ethernet.getQueueLength(A.node)).toBe(0);
    });

    it('should drop a packet that finds the buffer full', () => {
      const { A, B } = makeLine();
      const packet = makePacket();

      // one on the line, the rest fill the buffer
      for (let idx = 0; idx <= BUFFER_SIZE; idx++) {
        send(A, B, makePacket());
      }

      const events = send(A, B, packet);

      expect(events).toEqual([{
        kind: SIMULATION_EVENT.DROP,
        data: {
          protocol: A.ethernet,
          data: packet,
          reason: PACKET_DROP_REASON.BUFFER_OVERFLOW,
        },
        eta: 0,
      }]);
      expect(A.ethernet.getQueueLength(B.node)).toBe(BUFFER_SIZE);
    });

    it('should size a line\'s buffer by the node\'s override for that neighbour', () => {
      const { A, B } = makeLine(LINK_TYPE.FULL_DUPLEX, {
        default: BUFFER_SIZE,
        overrides: { 2: 1 },
      });
      const kinds = (events: RelativeSimulationEvent[]) => events.map(({ kind }) => kind);

      send(A, B, makePacket()); // on the line
      send(A, B, makePacket()); // fills A's one-frame buffer to B

      expect(kinds(send(A, B, makePacket()))).toEqual([SIMULATION_EVENT.DROP]);

      send(B, A, makePacket());

      expect(kinds(send(B, A, makePacket()))).toEqual([]);
      expect(kinds(send(B, A, makePacket()))).toEqual([]);
    });

    it('should refuse to queue for a node it is not connected to', () => {
      const { A, C } = makeLine();

      expect(() => A.ethernet.onRequest({
        data: makePacket(),
        context: {
          next: C,
          length: 100,
        },
      })).toThrow();
      expect(() => A.ethernet.getQueueLength(C)).toThrow();
    });
  });

  describe('transmitting', () => {
    it('should send the queued frames first in, first out, one per turn', () => {
      const { A, B } = makeLine();
      const packets = [makePacket(), makePacket(), makePacket()];

      const [first] = sendAll(A, B, ...packets);
      const [second] = transmissions(clear(first.transmission));
      const [third] = transmissions(clear(second.transmission));

      const sent = [first, second, third];

      expect(sent.map(({ transmission }) => frameOf(transmission).data)).toEqual(packets);
      expect(sent.map(({ delay }) => delay)).toEqual([0, 0, 0]);
      expect(A.ethernet.getQueueLength(B.node)).toBe(0);
    });

    it('should take the line while a frame is on it', () => {
      const { A, B, isBusy } = makeLine();

      sendAll(A, B, makePacket());

      expect(isBusy(A, B)).toBe(true);
    });

    it('should defer to a busy line', () => {
      const { A, B } = makeLine();

      sendAll(A, B, makePacket());

      expect(send(A, B, makePacket())).toEqual([]);
      expect(A.ethernet.getQueueLength(B.node)).toBe(1);
    });

    it('should free the line once nothing is left to send', () => {
      const { A, B, isBusy } = makeLine();

      const transmission = transmissionOf(A, B, makePacket());

      expect(clear(transmission)).toEqual([]);
      expect(isBusy(A, B)).toBe(false);
    });

    it('should ignore a line timer it does not know, or one that already fired', () => {
      const { A, B, isBusy } = makeLine();

      const transmission = transmissionOf(A, B, makePacket());

      send(A, B, makePacket());
      clear(transmission);

      expect(clear(transmission)).toEqual([]);
      expect(A.ethernet.onTimer(42)).toEqual([]);
      expect(isBusy(A, B)).toBe(true);
    });

    describe('on a full-duplex line', () => {
      it('should let both directions send at once', () => {
        const { A, B } = makeLine(LINK_TYPE.FULL_DUPLEX);

        sendAll(A, B, makePacket());

        expect(sendAll(B, A, makePacket())).toHaveLength(1);
      });

      it('should keep sending its own frames rather than hand the line over', () => {
        const { A, B } = makeLine(LINK_TYPE.FULL_DUPLEX);
        const second = makePacket();

        const [first] = sendAll(A, B, makePacket(), second);

        sendAll(B, A, makePacket(), makePacket());

        const [next] = transmissions(clear(first.transmission));

        expect(frameOf(next.transmission).data).toBe(second);
        expect(next.delay).toBe(0);
        expect(B.ethernet.getQueueLength(A.node)).toBe(1);
      });
    });

    describe('on a half-duplex line', () => {
      it('should share one line between both directions', () => {
        const { A, B } = makeLine(LINK_TYPE.HALF_DUPLEX);

        sendAll(A, B, makePacket());

        expect(send(B, A, makePacket())).toEqual([]);
        expect(B.ethernet.getQueueLength(A.node)).toBe(1);
      });

      it('should hand the line to the other end after a frame, paying the turnaround', () => {
        const { A, B, isBusy } = makeLine(LINK_TYPE.HALF_DUPLEX);
        const reply = makePacket();

        const [first] = sendAll(A, B, makePacket(), makePacket());

        send(B, A, reply);

        const [next] = transmissions(clear(first.transmission));

        expect(frameOf(next.transmission).data).toBe(reply);
        expect(frameOf(next.transmission).source).toBe(B.node);
        expect(next.delay).toBe(TURNAROUND_DELAY);
        expect(B.ethernet.getQueueLength(A.node)).toBe(0);
        expect(A.ethernet.getQueueLength(B.node)).toBe(1);
        expect(isBusy(A, B)).toBe(true);
      });

      it('should let the other end be woken for the next turn once its frame clears the line', () => {
        const { A, B } = makeLine(LINK_TYPE.HALF_DUPLEX);
        const mine = makePacket();

        const [first] = sendAll(A, B, makePacket(), mine);

        send(B, A, makePacket());

        const [reply] = transmissions(clear(first.transmission));

        expect(reply.transmission.sender).toBe(B.ethernet);

        // B's frame is through: B hands the line back to A, whose frame has waited
        const [next] = transmissions(clear(reply.transmission));

        expect(frameOf(next.transmission).data).toBe(mine);
        expect(next.delay).toBe(TURNAROUND_DELAY);
      });

      it('should keep the line without a turnaround when the other end has nothing to send', () => {
        const { A, B } = makeLine(LINK_TYPE.HALF_DUPLEX);
        const second = makePacket();

        const [first] = sendAll(A, B, makePacket(), second);

        const [next] = transmissions(clear(first.transmission));

        expect(frameOf(next.transmission).data).toBe(second);
        expect(next.delay).toBe(0);
      });
    });
  });

  describe('receiving', () => {
    it('should pass an intact frame\'s packet up, naming the neighbour it came from', () => {
      const { A, B } = makeLine();
      const packet = makePacket();

      const events = arrive(transmissionOf(A, B, packet));

      expect(events).toEqual([{
        kind: SIMULATION_EVENT.INDICATION,
        data: expect.objectContaining({
          protocol: NETWORK,
          indication: {
            data: packet,
            context: { previous: A.node },
          },
        }),
        eta: 0,
      }]);
    });

    it('should drop a corrupted frame without passing anything up', () => {
      const { A, B } = makeLine();
      const packet = makePacket();

      expect(arrive(transmissionOf(A, B, packet), true)).toEqual([{
        kind: SIMULATION_EVENT.DROP,
        data: {
          protocol: B.ethernet,
          data: packet,
          reason: PACKET_DROP_REASON.CORRUPTED,
        },
        eta: 0,
      }]);
    });

    it('should not acknowledge or answer a frame in any way', () => {
      const { A, B } = makeLine();

      const events = arrive(transmissionOf(A, B, makePacket()));

      expect(events.map(({ kind }) => kind)).toEqual([SIMULATION_EVENT.INDICATION]);
    });

    it('should refuse to deliver without a network layer above', () => {
      const { A, B } = makeLine();

      B.ethernet.above = null;

      expect(() => arrive(transmissionOf(A, B, makePacket()))).toThrow();
    });
  });
});
