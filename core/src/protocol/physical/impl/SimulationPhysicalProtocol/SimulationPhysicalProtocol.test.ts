import {
  describe,
  expect,
  it,
} from 'vitest';
import { SimulationPhysicalProtocol } from '@netsim/core/protocol/physical/impl/SimulationPhysicalProtocol/SimulationPhysicalProtocol';
import type { SimulationPhysicalUpperBoundary } from '@netsim/core/protocol/physical/impl/SimulationPhysicalProtocol/SimulationPhysicalProtocol.services';
import type {
  Protocol,
  Service,
} from '@netsim/core/protocol/Protocol';
import { SIMULATION_EVENT } from '@netsim/core/simulation/events/SimulationEvent';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';

// Spec for the physical protocol at one end of a line. The medium is the simulation's PHYSICAL_* handlers
// (see their own spec), so this end only:
// - puts a frame on the line as a PHYSICAL_TX_START naming itself as the sender, right away
// - passes up what the medium tells it: a frame that came in, and that the line is free again

// The physical protocol only carries node references and its data link around, it never calls into them
const A = { id: 1 } as unknown as StatefulNode;
const B = { id: 2 } as unknown as StatefulNode;
const DATA_LINK = { id: 'data_link' } as unknown as Protocol<Service, SimulationPhysicalUpperBoundary>;

const FRAME = { id: 'frame' };
const FRAME_LENGTH = 100; // bytes

function makePhysical(): SimulationPhysicalProtocol {
  const physical = new SimulationPhysicalProtocol(A);

  physical.above = DATA_LINK;

  return physical;
}

describe('SimulationPhysicalProtocol', () => {
  describe('sending', () => {
    it('should put the frame on the line right away, as a transmission from itself to the next hop', () => {
      const physical = makePhysical();

      const events = physical.onRequest({
        data: FRAME,
        context: {
          next: B,
          length: FRAME_LENGTH,
        },
      });

      expect(events).toEqual([{
        kind: SIMULATION_EVENT.PHYSICAL_TX_START,
        data: {
          transmission: {
            sender: physical,
            source: A,
            destination: B,
            frame: FRAME,
            length: FRAME_LENGTH,
            corrupted: false,
          },
        },
        eta: 0,
      }]);
    });
  });

  describe('relaying the medium', () => {
    it('should pass a frame that came in up to its data link as it is', () => {
      const physical = makePhysical();
      const indication = {
        data: FRAME,
        context: {
          previous: B,
          length: FRAME_LENGTH,
          corrupted: true,
        },
      };

      expect(physical.onIndication(indication)).toEqual([{
        kind: SIMULATION_EVENT.INDICATION,
        data: expect.objectContaining({
          protocol: DATA_LINK,
          indication,
        }),
        eta: 0,
      }]);
    });

    it('should tell its data link the line is free again', () => {
      const physical = makePhysical();
      const confirm = {
        data: FRAME,
        context: { next: B },
      };

      expect(physical.onConfirm(confirm)).toEqual([{
        kind: SIMULATION_EVENT.CONFIRM,
        data: expect.objectContaining({
          protocol: DATA_LINK,
          confirm,
        }),
        eta: 0,
      }]);
    });

    it('should refuse to pass anything up without a data link above', () => {
      const physical = makePhysical();

      physical.above = null;

      expect(() => physical.onIndication({
        data: FRAME,
        context: {
          previous: B,
          length: FRAME_LENGTH,
          corrupted: false,
        },
      })).toThrow();
      expect(() => physical.onConfirm({
        data: FRAME,
        context: { next: B },
      })).toThrow();
    });
  });
});
