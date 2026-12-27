import {
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import {
  LINK_MEDIUM,
  LINK_TYPE,
  type LinkMedium,
  type LinkType,
} from '@netsim/core/network/Link';
import type { SimulationPhysicalLowerBoundary } from '@netsim/core/protocol/physical/impl/SimulationPhysicalProtocol/SimulationPhysicalProtocol.services';
import type { Transmission } from '@netsim/core/protocol/physical/impl/SimulationPhysicalProtocol/SimulationPhysicalProtocol.transmission';
import type {
  Protocol,
  Service,
} from '@netsim/core/protocol/Protocol';
import { handlePhysicalCorruption } from '@netsim/core/simulation/events/handlers/physical/handlePhysicalCorruption';
import { handlePhysicalRxEnd } from '@netsim/core/simulation/events/handlers/physical/handlePhysicalRxEnd';
import { handlePhysicalTxEnd } from '@netsim/core/simulation/events/handlers/physical/handlePhysicalTxEnd';
import { handlePhysicalTxStart } from '@netsim/core/simulation/events/handlers/physical/handlePhysicalTxStart';
import {
  type RelativeSimulationEvent,
  SIMULATION_EVENT,
  type SimulationEvent,
} from '@netsim/core/simulation/events/SimulationEvent';
import type { Simulation } from '@netsim/core/simulation/Simulation';
import { BANDWIDTH_FACTOR } from '@netsim/core/simulation/simulation.constants';
import { getPropagationDelay } from '@netsim/core/simulation/simulation.helpers';
import { makeStatefulLink } from '@netsim/core/simulation/state/StatefulLink';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';

// Spec for the medium, the PHYSICAL_* handlers between the physical protocols at both ends of a line:
// - putting a frame on the line takes its bits over the link's bandwidth (BANDWIDTH_FACTOR / weight),
//   crossing it takes the propagation delay of a line that long (the weight again) over its medium
// - the gremlin decides, once the last bit is on the line, whether the frame gets hit on the way
// - the frame reaches the physical protocol at the far end once its last bit is in, corrupted or not
// - the sending physical protocol hears the line is free once the frame is off it: at the end of the transmission
//   on a full-duplex line, only once the signal has cleared it on a half-duplex one

const WEIGHT = 4;
const FRAME_LENGTH = 100; // bytes
const TRANSMISSION_TIME = (FRAME_LENGTH * 8) / (BANDWIDTH_FACTOR / WEIGHT);

const propagationDelayOver = (medium: LinkMedium) => getPropagationDelay({
  weight: WEIGHT,
  medium,
});

// The physical protocols only receive events, the medium never calls into them
const SENDER = { id: 'physical:A' } as unknown as Protocol<Service, SimulationPhysicalLowerBoundary>;
const RECEIVER = { id: 'physical:B' } as unknown as Protocol<Service, SimulationPhysicalLowerBoundary>;

const FRAME = { id: 'frame' };

function makeLine({
  type = LINK_TYPE.FULL_DUPLEX,
  medium = LINK_MEDIUM.GROUND,
  corrupts = false,
}: {
  type?: LinkType;
  medium?: LinkMedium;
  corrupts?: boolean;
} = {}) {
  const link = makeStatefulLink({
    id: 1,
    sourceId: 1,
    targetId: 2,
    type,
    medium,
    weight: WEIGHT,
    bitErrorRate: 0,
  });

  const makeNode = (id: number, physicalProtocol: unknown) => {
    const node = {
      id,
      stack: { physical: physicalProtocol }, // where the medium finds a node's end of the line
      getLinkTo: () => link.getProxy(node),
    } as unknown as StatefulNode;

    return node;
  };

  const A = makeNode(1, SENDER);
  const B = makeNode(2, RECEIVER);

  const scheduled: RelativeSimulationEvent[] = [];
  const gremlin = {
    rollForCorruption: vi.fn(() => corrupts),
    pickWaitTime: vi.fn((max: number) => max / 2),
  };
  const simulation = {
    schedule: (...events: RelativeSimulationEvent[]) => scheduled.push(...events),
    gremlin,
  } as unknown as Simulation;

  const transmission: Transmission = {
    sender: SENDER,
    source: A,
    destination: B,
    frame: FRAME,
    length: FRAME_LENGTH,
    corrupted: false,
  };

  return {
    A,
    B,
    transmission,
    simulation,
    scheduled,
    gremlin,
  };
}

function eventOf<K extends SimulationEvent['kind']>(kind: K, data: SimulationEvent<K>['data']): SimulationEvent<K> {
  return {
    kind,
    data,
    time: 0,
    serial: 0,
  } as SimulationEvent<K>;
}

function etaOf(events: RelativeSimulationEvent[], kind: RelativeSimulationEvent['kind']): number | undefined {
  return events.find((event) => event.kind === kind)?.eta;
}

describe('the medium (PHYSICAL_* handlers)', () => {
  describe('at the start of a transmission', () => {
    it('should take the frame\'s bits over the link\'s bandwidth to put it on the line', () => {
      const { transmission, simulation, scheduled } = makeLine();

      handlePhysicalTxStart(eventOf(SIMULATION_EVENT.PHYSICAL_TX_START, { transmission }), simulation);

      expect(TRANSMISSION_TIME).toBe(3.2);
      expect(etaOf(scheduled, SIMULATION_EVENT.PHYSICAL_TX_END)).toBe(TRANSMISSION_TIME);
    });

    it.each([LINK_MEDIUM.GROUND, LINK_MEDIUM.SATELLITE])('should take the %s propagation delay for the signal to reach the far end', (medium) => {
      const { transmission, simulation, scheduled } = makeLine({ medium });

      handlePhysicalTxStart(eventOf(SIMULATION_EVENT.PHYSICAL_TX_START, { transmission }), simulation);

      expect(etaOf(scheduled, SIMULATION_EVENT.PHYSICAL_RX_START)).toBe(propagationDelayOver(medium));
    });
  });

  describe('at the end of a transmission', () => {
    it.each([LINK_MEDIUM.GROUND, LINK_MEDIUM.SATELLITE])('should let the last bit take the %s propagation delay to arrive', (medium) => {
      const { transmission, simulation, scheduled } = makeLine({ medium });

      handlePhysicalTxEnd(eventOf(SIMULATION_EVENT.PHYSICAL_TX_END, { transmission }), simulation);

      expect(etaOf(scheduled, SIMULATION_EVENT.PHYSICAL_RX_END)).toBe(propagationDelayOver(medium));
    });

    it('should tell the sender the line is free once the last bit is on a full-duplex line', () => {
      const { B, transmission, simulation, scheduled } = makeLine({ type: LINK_TYPE.FULL_DUPLEX });

      handlePhysicalTxEnd(eventOf(SIMULATION_EVENT.PHYSICAL_TX_END, { transmission }), simulation);

      expect(scheduled.filter(({ kind }) => kind === SIMULATION_EVENT.CONFIRM)).toEqual([{
        kind: SIMULATION_EVENT.CONFIRM,
        data: expect.objectContaining({
          protocol: SENDER,
          confirm: {
            data: FRAME,
            context: { next: B },
          },
        }),
        eta: 0,
      }]);
    });

    it('should not free a half-duplex line while the signal is still on it', () => {
      const { transmission, simulation, scheduled } = makeLine({ type: LINK_TYPE.HALF_DUPLEX });

      handlePhysicalTxEnd(eventOf(SIMULATION_EVENT.PHYSICAL_TX_END, { transmission }), simulation);

      expect(scheduled.map(({ kind }) => kind)).not.toContain(SIMULATION_EVENT.CONFIRM);
    });

    it('should ask the gremlin about the whole frame on this line', () => {
      const { transmission, simulation, gremlin } = makeLine();

      handlePhysicalTxEnd(eventOf(SIMULATION_EVENT.PHYSICAL_TX_END, { transmission }), simulation);

      expect(gremlin.rollForCorruption).toHaveBeenCalledWith(transmission);
    });

    it('should hit a frame the gremlin picks somewhere on its way', () => {
      const { transmission, simulation, scheduled } = makeLine({ corrupts: true });

      handlePhysicalTxEnd(eventOf(SIMULATION_EVENT.PHYSICAL_TX_END, { transmission }), simulation);

      expect(etaOf(scheduled, SIMULATION_EVENT.PHYSICAL_CORRUPTION))
        .toBe(propagationDelayOver(LINK_MEDIUM.GROUND) / 2);
    });

    it('should leave a frame the gremlin spares alone', () => {
      const { transmission, simulation, scheduled } = makeLine();

      handlePhysicalTxEnd(eventOf(SIMULATION_EVENT.PHYSICAL_TX_END, { transmission }), simulation);

      expect(scheduled.map(({ kind }) => kind)).not.toContain(SIMULATION_EVENT.PHYSICAL_CORRUPTION);
    });
  });

  describe('a corruption', () => {
    it('should mark the frame on the line as corrupted', () => {
      const { transmission, simulation } = makeLine();

      handlePhysicalCorruption(eventOf(SIMULATION_EVENT.PHYSICAL_CORRUPTION, { transmission }), simulation);

      expect(transmission.corrupted).toBe(true);
    });
  });

  describe('at the end of the reception', () => {
    it.each([false, true])('should hand the frame to the far end\'s physical protocol, corrupted: %s', (corrupted) => {
      const { A, transmission, simulation, scheduled } = makeLine();

      transmission.corrupted = corrupted;
      handlePhysicalRxEnd(eventOf(SIMULATION_EVENT.PHYSICAL_RX_END, { transmission }), simulation);

      expect(scheduled.filter(({ kind }) => kind === SIMULATION_EVENT.INDICATION)).toEqual([{
        kind: SIMULATION_EVENT.INDICATION,
        data: expect.objectContaining({
          protocol: RECEIVER,
          indication: {
            data: FRAME,
            context: {
              previous: A,
              length: FRAME_LENGTH,
              corrupted,
            },
          },
        }),
        eta: 0,
      }]);
    });

    it('should tell the sender a half-duplex line is free once the signal has cleared it', () => {
      const { B, transmission, simulation, scheduled } = makeLine({ type: LINK_TYPE.HALF_DUPLEX });

      handlePhysicalRxEnd(eventOf(SIMULATION_EVENT.PHYSICAL_RX_END, { transmission }), simulation);

      expect(scheduled.filter(({ kind }) => kind === SIMULATION_EVENT.CONFIRM)).toEqual([expect.objectContaining({
        data: expect.objectContaining({
          protocol: SENDER,
          confirm: {
            data: FRAME,
            context: { next: B },
          },
        }),
      })]);
    });

    it('should not free a full-duplex line twice', () => {
      const { transmission, simulation, scheduled } = makeLine({ type: LINK_TYPE.FULL_DUPLEX });

      handlePhysicalRxEnd(eventOf(SIMULATION_EVENT.PHYSICAL_RX_END, { transmission }), simulation);

      expect(scheduled.map(({ kind }) => kind)).not.toContain(SIMULATION_EVENT.CONFIRM);
    });
  });
});
