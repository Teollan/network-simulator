import {
  describe,
  expect,
  it,
} from 'vitest';
import type { ApplicationData } from '@netsim/core/protocol/application/impl/SimulationApplicationProtocol/SimulationApplicationProtocol.data';
import type {
  Protocol,
  Service,
} from '@netsim/core/protocol/Protocol';
import { UDP } from '@netsim/core/protocol/transport/impl/UDP/UDP';
import { UDP_HEADER_LENGTH } from '@netsim/core/protocol/transport/impl/UDP/UDP.constants';
import type { UdpDatagram } from '@netsim/core/protocol/transport/impl/UDP/UDP.datagram';
import type {
  UdpLowerBoundary,
  UdpUpperBoundary,
} from '@netsim/core/protocol/transport/impl/UDP/UDP.services';
import {
  type RelativeSimulationEvent,
  SIMULATION_EVENT,
} from '@netsim/core/simulation/events/SimulationEvent';
import type {
  IndicationEventData,
  RequestEventData,
} from '@netsim/core/simulation/events/SimulationEvent.helpers';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';

const MTU = 128;

// UDP only carries node references around, it never calls into them
const A = { id: 'A' } as unknown as StatefulNode;
const B = { id: 'B' } as unknown as StatefulNode;
const R = { id: 'R' } as unknown as StatefulNode; // the hop a datagram arrives from

// UDP only puts its neighbours into the events it returns, it never calls into them either
const APPLICATION = { id: 'application' } as unknown as Protocol<Service, UdpUpperBoundary>;
const NETWORK = { id: 'network' } as unknown as Protocol<UdpLowerBoundary, Service>;

function makeUdp(): UDP {
  const udp = new UDP(A, { mtu: MTU });

  udp.above = APPLICATION;
  udp.below = NETWORK;

  return udp;
}

function makeRequest(id: string, length: number): UdpUpperBoundary['request'] {
  return {
    data: {
      id,
      length,
    },
    context: {
      source: A,
      destination: B,
      length,
    },
  };
}

function makeIndication(data: ApplicationData): UdpLowerBoundary['indication'] {
  return {
    data: {
      source: A,
      destination: B,
      length: UDP_HEADER_LENGTH + data.length,
      data,
    },
    context: { previous: R },
  };
}

function requests(events: RelativeSimulationEvent[]): RequestEventData[] {
  return events.flatMap((event) => (event.kind === SIMULATION_EVENT.REQUEST ? [event.data] : []));
}

function indications(events: RelativeSimulationEvent[]): IndicationEventData[] {
  return events.flatMap((event) => (event.kind === SIMULATION_EVENT.INDICATION ? [event.data] : []));
}

// the datagram UDP asks the network layer to carry
function datagramOf(events: RelativeSimulationEvent[]): UdpDatagram<ApplicationData> {
  const [request] = requests(events);

  return request.request.data as UdpDatagram<ApplicationData>;
}

describe('UDP', () => {
  describe('requests from the application', () => {
    it('should ask the network layer to carry exactly one datagram, starting no timers', () => {
      const udp = makeUdp();

      const events = udp.onRequest(makeRequest('A::1', 64));

      expect(events.map(({ kind }) => kind)).toEqual([SIMULATION_EVENT.REQUEST]);
      expect(requests(events)[0].protocol).toBe(NETWORK);
      expect(events[0].eta).toBe(0);
    });

    it('should address the datagram from source to destination', () => {
      const udp = makeUdp();

      expect(datagramOf(udp.onRequest(makeRequest('A::1', 64)))).toMatchObject({
        source: A,
        destination: B,
      });
    });

    it('should add the header to the datagram length', () => {
      const udp = makeUdp();

      expect(datagramOf(udp.onRequest(makeRequest('A::1', 64))).length).toBe(64 + UDP_HEADER_LENGTH);
    });

    it('should carry the application data unchanged', () => {
      const udp = makeUdp();
      const request = makeRequest('A::1', 64);

      expect(datagramOf(udp.onRequest(request)).data).toBe(request.data);
    });

    it('should ask the network layer for the request\'s addressing and the whole datagram\'s length', () => {
      const udp = makeUdp();
      const request = makeRequest('A::1', 64);

      const [{ request: forwarded }] = requests(udp.onRequest(request));

      expect(forwarded.context).toEqual({
        source: A,
        destination: B,
        length: 64 + UDP_HEADER_LENGTH,
      });
    });

    it('should accept a message whose datagram exactly fills the MTU', () => {
      const udp = makeUdp();

      expect(() => udp.onRequest(makeRequest('A::1', MTU - UDP_HEADER_LENGTH))).not.toThrow();
    });

    it('should reject a message whose datagram exceeds the MTU instead of splitting it', () => {
      const udp = makeUdp();

      expect(() => udp.onRequest(makeRequest('A::1', MTU - UDP_HEADER_LENGTH + 1))).toThrow();
    });

    it('should not keep state between requests', () => {
      const udp = makeUdp();

      const first = udp.onRequest(makeRequest('A::1', 64));
      const second = udp.onRequest(makeRequest('A::1', 64));

      expect(second).toEqual(first);
    });

    it('should refuse to send without a network layer below', () => {
      const udp = new UDP(A, { mtu: MTU });

      expect(() => udp.onRequest(makeRequest('A::1', 64))).toThrow();
    });
  });

  describe('indications from the network', () => {
    it('should hand the payload up to the application and nothing else', () => {
      const udp = makeUdp();
      const data = {
        id: 'A::1',
        length: 64,
      };

      const events = udp.onIndication(makeIndication(data));

      expect(events.map(({ kind }) => kind)).toEqual([SIMULATION_EVENT.INDICATION]);
      expect(indications(events)).toEqual([expect.objectContaining({
        protocol: APPLICATION,
        indication: {
          data,
          context: { previous: R },
        },
      })]);
    });

    it('should not acknowledge', () => {
      const udp = makeUdp();

      const events = udp.onIndication(makeIndication({
        id: 'A::1',
        length: 64,
      }));

      expect(requests(events)).toEqual([]);
    });

    it('should deliver duplicates every time', () => {
      const udp = makeUdp();
      const indication = makeIndication({
        id: 'A::1',
        length: 64,
      });

      const first = udp.onIndication(indication);
      const second = udp.onIndication(indication);

      expect(first).toHaveLength(1);
      expect(second).toEqual(first);
    });

    it('should deliver in arrival order, not reorder', () => {
      const udp = makeUdp();

      const events = ['A::3', 'A::1', 'A::2'].flatMap((id) => udp.onIndication(makeIndication({
        id,
        length: 64,
      })));

      expect(indications(events).map(({ indication }) => indication.data)).toEqual(['A::3', 'A::1', 'A::2'].map((id) => ({
        id,
        length: 64,
      })));
    });

    it('should refuse to deliver without an application above', () => {
      const udp = new UDP(A, { mtu: MTU });

      expect(() => udp.onIndication(makeIndication({
        id: 'A::1',
        length: 64,
      }))).toThrow();
    });
  });

  describe('round trip', () => {
    it('should deliver what the peer sent', () => {
      const sender = makeUdp();
      const receiver = makeUdp();
      const request = makeRequest('A::1', 64);

      const datagram = datagramOf(sender.onRequest(request));
      const [delivered] = indications(receiver.onIndication({
        data: datagram,
        context: { previous: A },
      }));

      expect(delivered.indication.data).toEqual(request.data);
    });
  });
});
