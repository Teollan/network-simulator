import {
  describe,
  expect,
  it,
} from 'vitest';
import type {
  ApplicationData,
  ApplicationMessage,
} from '@/modules/protocol/application/ApplicationData';
import { TRANSPORT_ACTION } from '@/modules/protocol/transport/TransportAction';
import { TRANSPORT_PROTOCOL } from '@/modules/protocol/transport/TransportData';
import {
  UDP,
  UDP_HEADER_LENGTH,
  type UdpDatagram,
} from '@/modules/protocol/transport/impl/UDP/UDP';
import type { StatefulNode } from '@/modules/simulation/state/StatefulNode';

const MTU = 128;

// UDP only carries node references around, it never calls into them
const A = { id: 'A' } as unknown as StatefulNode;
const B = { id: 'B' } as unknown as StatefulNode;

function makeMessage(id: number, length: number): ApplicationMessage {
  return {
    source: A,
    destination: B,
    protocol: TRANSPORT_PROTOCOL.UDP,
    data: {
      id,
      length,
    },
  };
}

function makeDatagram(data: ApplicationData): UdpDatagram {
  return {
    protocol: TRANSPORT_PROTOCOL.UDP,
    source: A,
    destination: B,
    length: UDP_HEADER_LENGTH + data.length,
    data,
  };
}

describe('UDP', () => {
  describe('onSend', () => {
    it('should emit exactly one send', () => {
      const udp = new UDP({ mtu: MTU });

      const actions = udp.onSend(makeMessage(1, 64));

      expect(actions).toHaveLength(1);
      expect(actions[0].kind).toBe(TRANSPORT_ACTION.SEND);
    });

    it('should never start a timer', () => {
      const udp = new UDP({ mtu: MTU });

      const kinds = udp
        .onSend(makeMessage(1, 64))
        .map((action) => action.kind);

      expect(kinds).not.toContain(TRANSPORT_ACTION.TIMER_START);
    });

    it('should address the datagram from source to destination', () => {
      const udp = new UDP({ mtu: MTU });

      const [send] = udp.onSend(makeMessage(1, 64));

      expect(send).toMatchObject({
        data: {
          protocol: TRANSPORT_PROTOCOL.UDP,
          source: A,
          destination: B,
        },
      });
    });

    it('should add the header to the datagram length', () => {
      const udp = new UDP({ mtu: MTU });

      const [send] = udp.onSend(makeMessage(1, 64));

      expect(send).toMatchObject({
        data: { length: 64 + UDP_HEADER_LENGTH },
      });
    });

    it('should carry the application data unchanged', () => {
      const udp = new UDP({ mtu: MTU });
      const message = makeMessage(1, 64);

      const [send] = udp.onSend(message);

      expect(send).toMatchObject({
        data: { data: message.data },
      });
    });

    it('should accept a message whose datagram exactly fills the MTU', () => {
      const udp = new UDP({ mtu: MTU });

      expect(() => udp.onSend(makeMessage(1, MTU - UDP_HEADER_LENGTH))).not.toThrow();
    });

    it('should reject a message whose datagram exceeds the MTU instead of splitting it', () => {
      const udp = new UDP({ mtu: MTU });

      expect(() => udp.onSend(makeMessage(1, MTU - UDP_HEADER_LENGTH + 1))).toThrow();
    });

    it('should not keep state between sends', () => {
      const udp = new UDP({ mtu: MTU });

      const first = udp.onSend(makeMessage(1, 64));
      const second = udp.onSend(makeMessage(1, 64));

      expect(second).toEqual(first);
    });
  });

  describe('onReceive', () => {
    it('should deliver the payload and nothing else', () => {
      const udp = new UDP({ mtu: MTU });
      const data = {
        id: 1,
        length: 64,
      };

      const actions = udp.onReceive(makeDatagram(data));

      expect(actions).toEqual([{
        kind: TRANSPORT_ACTION.RECEIVE,
        data,
      }]);
    });

    it('should not acknowledge', () => {
      const udp = new UDP({ mtu: MTU });

      const kinds = udp
        .onReceive(makeDatagram({
          id: 1,
          length: 64,
        }))
        .map((action) => action.kind);

      expect(kinds).not.toContain(TRANSPORT_ACTION.SEND);
    });

    it('should deliver duplicates every time', () => {
      const udp = new UDP({ mtu: MTU });
      const datagram = makeDatagram({
        id: 1,
        length: 64,
      });

      const first = udp.onReceive(datagram);
      const second = udp.onReceive(datagram);

      expect(first).toHaveLength(1);
      expect(second).toEqual(first);
    });

    it('should deliver in arrival order, not reorder', () => {
      const udp = new UDP({ mtu: MTU });

      const actions = [3, 1, 2]
        .flatMap((id) => udp.onReceive(makeDatagram({
          id,
          length: 64,
        })));

      expect(actions).toEqual([3, 1, 2].map((id) => ({
        kind: TRANSPORT_ACTION.RECEIVE,
        data: {
          id,
          length: 64,
        },
      })));
    });
  });

  describe('round trip', () => {
    it('should deliver what the peer sent', () => {
      const sender = new UDP({ mtu: MTU });
      const receiver = new UDP({ mtu: MTU });
      const message = makeMessage(1, 64);

      const [send] = sender.onSend(message);

      if (send.kind !== TRANSPORT_ACTION.SEND || send.data.protocol !== TRANSPORT_PROTOCOL.UDP) {
        throw Error('Expected a UDP send');
      }

      const [receive] = receiver.onReceive(send.data);

      expect(receive).toEqual({
        kind: TRANSPORT_ACTION.RECEIVE,
        data: message.data,
      });
    });
  });

  describe('onTimeout', () => {
    it('should refuse, since UDP never sets timers', () => {
      const udp = new UDP({ mtu: MTU });

      expect(() => udp.onTimeout(1)).toThrow();
    });
  });
});
