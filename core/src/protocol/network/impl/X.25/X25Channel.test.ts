import {
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import type { X25 } from '@netsim/core/protocol/network/impl/X.25/X25';
import {
  GFI_MODULO_8,
  PTI,
  X25_HEADER_LENGTH,
} from '@netsim/core/protocol/network/impl/X.25/X25.constants';
import type { X25Packet } from '@netsim/core/protocol/network/impl/X.25/X25.packet';
import { X25Channel } from '@netsim/core/protocol/network/impl/X.25/X25Channel';
import { SIMULATION_EVENT } from '@netsim/core/simulation/events/SimulationEvent';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';

// Spec for a single logical channel, below what X25 exposes: what a channel keeps between packets.
// The owner is a stub: the channel only hands it packets to switch and reads its neighbours.

const R = { id: 2 } as unknown as StatefulNode; // the transit node owning the channel
const B = { id: 3 } as unknown as StatefulNode; // the next hop the channel leads to

function makeOwner() {
  return {
    above: { id: 'transport' },
    below: { id: 'data_link' },
    switchPacket: vi.fn(() => []),
    routeCallRequest: vi.fn(() => []),
  } as unknown as X25;
}

// the outgoing channel a transit node opens towards B for a call it switches
function makeEgress(): X25Channel {
  return new X25Channel({
    x25: makeOwner(),
    host: R,
    peer: B,
    lcgn: 0xF,
    lcn: 0xFF,
  });
}

const callRequest: X25Packet = {
  gfi: GFI_MODULO_8,
  lcgn: 0x0,
  lcn: 0x01,
  pti: PTI.CALL_REQUEST,
  address: {
    called: 3,
    calling: 1,
  },
  facilities: { transit: [1] },
};

const callAccepted: X25Packet = {
  gfi: GFI_MODULO_8,
  lcgn: 0xF,
  lcn: 0xFF,
  pti: PTI.CALL_ACCEPTED,
};

const data: X25Packet = {
  gfi: GFI_MODULO_8,
  lcgn: 0x0,
  lcn: 0x01,
  pti: PTI.DATA,
  data: 'payload',
};

describe('X.25 logical channel', () => {
  describe('carrying a switched call', () => {
    it('should send exactly one Call Request on to the next hop', () => {
      const egress = makeEgress();

      const events = egress.onPacketOut(callRequest, X25_HEADER_LENGTH + 3);

      expect(events.map((event) => event.kind)).toEqual([SIMULATION_EVENT.REQUEST]);
    });

    it('should hold nothing back once the call is connected', () => {
      const egress = makeEgress();

      egress.onPacketOut(callRequest, X25_HEADER_LENGTH + 3);
      egress.onPacketIn(callAccepted, {
        isDte: false,
        length: X25_HEADER_LENGTH,
      });

      // anything still held would go out with the next packet
      egress.talk();
      const events = egress.onPacketOut(data, X25_HEADER_LENGTH + 10);

      expect(events).toHaveLength(1);
      expect(events[0]).toMatchObject({ data: { request: { data: { pti: PTI.DATA } } } });
    });
  });
});
