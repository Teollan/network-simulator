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
import {
  DATA_LINK_ACTION,
  type DataLinkAction,
} from '@netsim/core/protocol/data-link/DataLinkAction';
import {
  ETHERNET2_FCS_LENGTH,
  ETHERNET2_HEADER_LENGTH,
  ETHERNET2_MAX_PAYLOAD_LENGTH,
  ETHERNET2_MIN_PAYLOAD_LENGTH,
  Ethernet2,
  getEthernet2FrameLength,
} from '@netsim/core/protocol/data-link/impl/Ethernet2/Ethernet2';
import type { Ethernet2Frame } from '@netsim/core/protocol/data-link/impl/Ethernet2/Ethernet2Frame';
import type { NetworkData } from '@netsim/core/protocol/network/NetworkData';
import { PACKET_DROP_REASON } from '@netsim/core/simulation/events/SimulationEvent';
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

const BUFFER_SIZE = 4;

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
    } as unknown as StatefulNode & { dataLinkProtocol: Ethernet2 };

    const ethernet = new Ethernet2(node);

    node.dataLinkProtocol = ethernet;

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

// Ethernet II only reads a packet's length
function makePacket(length = 100): NetworkData {
  return { length } as NetworkData;
}

function kinds(actions: DataLinkAction[]) {
  return actions.map((action) => action.kind);
}

function transmissions(actions: DataLinkAction[]) {
  return actions.flatMap((action) => (action.kind === DATA_LINK_ACTION.TRANSMIT ? [action] : []));
}

// Queues the packets on from's line to to, then starts the line: the first frame goes out
function sendAll(from: Node, to: Node, ...packets: NetworkData[]) {
  for (const packet of packets) {
    from.ethernet.onSend(packet, to.node);
  }

  return transmissions(from.ethernet.onPump(to.node, true));
}

// The frame Ethernet II puts on the line for a packet
function frameOf(from: Node, to: Node, packet: NetworkData): Ethernet2Frame {
  const [transmission] = sendAll(from, to, packet);

  return transmission.frame as Ethernet2Frame;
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

      const frame = frameOf(A, B, makePacket());

      expect(frame.source).toBe(A.node);
      expect(frame.destination).toBe(B.node);
    });

    it('should carry the packet unchanged', () => {
      const { A, B } = makeLine();
      const packet = makePacket();

      expect(frameOf(A, B, packet).data).toBe(packet);
    });

    it.each([1, 40, 100, 1500])('should size the frame of a %i B packet', (length) => {
      const { A, B } = makeLine();

      expect(frameOf(A, B, makePacket(length)).length).toBe(getEthernet2FrameLength(length));
    });

    it('should send frames intact', () => {
      const { A, B } = makeLine();

      expect(frameOf(A, B, makePacket()).isCorrupted).toBe(false);
    });

    it('should refuse a packet over the 1500 B payload', () => {
      const { A, B } = makeLine(LINK_TYPE.FULL_DUPLEX, { default: Infinity });

      expect(() => A.ethernet.onSend(makePacket(1500), B.node)).not.toThrow();
      expect(() => A.ethernet.onSend(makePacket(1501), B.node)).toThrow();
    });
  });

  describe('queueing', () => {
    it('should queue the frame and ask to start the line, listening before talking', () => {
      const { A, B } = makeLine();

      const actions = A.ethernet.onSend(makePacket(), B.node);

      expect(actions).toEqual([{
        kind: DATA_LINK_ACTION.PUMP,
        peer: B.node,
        listenBeforeTalk: true,
      }]);
      expect(A.ethernet.getQueueLength(B.node)).toBe(1);
    });

    it('should count the frames waiting on each line', () => {
      const { A, B } = makeLine();

      for (let idx = 0; idx < 3; idx++) {
        A.ethernet.onSend(makePacket(), B.node);
      }

      expect(A.ethernet.getQueueLength(B.node)).toBe(3);
      expect(B.ethernet.getQueueLength(A.node)).toBe(0);
    });

    it('should drop a packet that finds the buffer full', () => {
      const { A, B } = makeLine();
      const packet = makePacket();

      for (let idx = 0; idx < BUFFER_SIZE; idx++) {
        A.ethernet.onSend(makePacket(), B.node);
      }

      const actions = A.ethernet.onSend(packet, B.node);

      expect(actions).toEqual([{
        kind: DATA_LINK_ACTION.DROP,
        data: packet,
        reason: PACKET_DROP_REASON.BUFFER_OVERFLOW,
      }]);
      expect(A.ethernet.getQueueLength(B.node)).toBe(BUFFER_SIZE);
    });

    it('should size a line\'s buffer by the node\'s override for that neighbour', () => {
      const { A, B } = makeLine(LINK_TYPE.FULL_DUPLEX, {
        default: BUFFER_SIZE,
        overrides: { 2: 1 },
      });

      A.ethernet.onSend(makePacket(), B.node);

      expect(kinds(A.ethernet.onSend(makePacket(), B.node))).toEqual([DATA_LINK_ACTION.DROP]);
      expect(kinds(B.ethernet.onSend(makePacket(), A.node))).toEqual([DATA_LINK_ACTION.PUMP]);
      expect(kinds(B.ethernet.onSend(makePacket(), A.node))).toEqual([DATA_LINK_ACTION.PUMP]);
    });

    it('should refuse to queue for a node it is not connected to', () => {
      const { A, C } = makeLine();

      expect(() => A.ethernet.onSend(makePacket(), C)).toThrow();
      expect(() => A.ethernet.getQueueLength(C)).toThrow();
    });
  });

  describe('transmitting', () => {
    it('should send the queued frames first in, first out, one per turn', () => {
      const { A, B } = makeLine();
      const packets = [makePacket(), makePacket(), makePacket()];

      const sent = [
        ...sendAll(A, B, ...packets),
        ...transmissions(A.ethernet.onPump(B.node, false)),
        ...transmissions(A.ethernet.onPump(B.node, false)),
      ];

      expect(sent.map(({ frame }) => frame.data)).toEqual(packets);
      expect(sent.map(({ delay }) => delay)).toEqual([0, 0, 0]);
      expect(A.ethernet.getQueueLength(B.node)).toBe(0);
    });

    it('should take the line while a frame is on it', () => {
      const { A, B, isBusy } = makeLine();

      sendAll(A, B, makePacket());

      expect(isBusy(A, B)).toBe(true);
    });

    it('should defer to a busy line when listening before talking', () => {
      const { A, B } = makeLine();

      sendAll(A, B, makePacket());
      A.ethernet.onSend(makePacket(), B.node);

      expect(A.ethernet.onPump(B.node, true)).toEqual([]);
      expect(A.ethernet.getQueueLength(B.node)).toBe(1);
    });

    it('should free the line once nothing is left to send', () => {
      const { A, B, isBusy } = makeLine();

      sendAll(A, B, makePacket());

      expect(A.ethernet.onPump(B.node, false)).toEqual([]);
      expect(isBusy(A, B)).toBe(false);
    });

    it('should do nothing when asked to start an idle line with nothing queued', () => {
      const { A, B, isBusy } = makeLine();

      expect(A.ethernet.onPump(B.node, true)).toEqual([]);
      expect(isBusy(A, B)).toBe(false);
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

        sendAll(A, B, makePacket(), second);
        B.ethernet.onSend(makePacket(), A.node);

        const [next] = transmissions(A.ethernet.onPump(B.node, false));

        expect(next.frame.data).toBe(second);
        expect(next.delay).toBe(0);
        expect(B.ethernet.getQueueLength(A.node)).toBe(1);
      });
    });

    describe('on a half-duplex line', () => {
      it('should share one line between both directions', () => {
        const { A, B } = makeLine(LINK_TYPE.HALF_DUPLEX);

        sendAll(A, B, makePacket());
        B.ethernet.onSend(makePacket(), A.node);

        expect(B.ethernet.onPump(A.node, true)).toEqual([]);
      });

      it('should hand the line to the other end after a frame, paying the turnaround', () => {
        const { A, B, isBusy } = makeLine(LINK_TYPE.HALF_DUPLEX);
        const reply = makePacket();

        sendAll(A, B, makePacket(), makePacket());
        B.ethernet.onSend(reply, A.node);

        const [next] = transmissions(A.ethernet.onPump(B.node, false));

        expect(next.frame.data).toBe(reply);
        expect(next.frame.source).toBe(B.node);
        expect(next.delay).toBe(TURNAROUND_DELAY);
        expect(B.ethernet.getQueueLength(A.node)).toBe(0);
        expect(A.ethernet.getQueueLength(B.node)).toBe(1);
        expect(isBusy(A, B)).toBe(true);
      });

      it('should keep the line without a turnaround when the other end has nothing to send', () => {
        const { A, B } = makeLine(LINK_TYPE.HALF_DUPLEX);
        const second = makePacket();

        sendAll(A, B, makePacket(), second);

        const [next] = transmissions(A.ethernet.onPump(B.node, false));

        expect(next.frame.data).toBe(second);
        expect(next.delay).toBe(0);
      });
    });
  });

  describe('receiving', () => {
    it('should pass an intact frame\'s packet up, naming the neighbour it came from', () => {
      const { A, B } = makeLine();
      const packet = makePacket();

      const actions = B.ethernet.onReceive(frameOf(A, B, packet));

      expect(actions).toEqual([{
        kind: DATA_LINK_ACTION.RECEIVE,
        previous: A.node,
        data: packet,
      }]);
    });

    it('should drop a corrupted frame without passing anything up', () => {
      const { A, B } = makeLine();
      const packet = makePacket();
      const frame = frameOf(A, B, packet);

      frame.isCorrupted = true;

      expect(B.ethernet.onReceive(frame)).toEqual([{
        kind: DATA_LINK_ACTION.DROP,
        data: packet,
        reason: PACKET_DROP_REASON.CORRUPTED,
      }]);
    });

    it('should not acknowledge or answer a frame in any way', () => {
      const { A, B } = makeLine();

      const actions = B.ethernet.onReceive(frameOf(A, B, makePacket()));

      expect(kinds(actions)).toEqual([DATA_LINK_ACTION.RECEIVE]);
    });
  });
});
