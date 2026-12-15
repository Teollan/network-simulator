import type { Transmission } from '@netsim/core/protocol/physical/impl/SimulationPhysicalProtocol/SimulationPhysicalProtocol.transmission';
import {
  isEventOfKind,
  SIMULATION_EVENT,
  type SimulationEvent,
} from '@netsim/core/simulation/events/SimulationEvent';
import { notNull } from '@netsim/core/util/functional';

export interface FrameInFlight {
  id: string;
  transmission: Transmission;
  progress: number; // 0 to 1
  isCorrupted: boolean;
}

export interface Snapshot {
  framesInFlightByLinkId: Map<number, FrameInFlight[]>
}

type FrameEventPair = readonly [
  SimulationEvent<typeof SIMULATION_EVENT.PHYSICAL_TX_START>,
  SimulationEvent<typeof SIMULATION_EVENT.PHYSICAL_RX_END>,
];

export class Timeline {
  private trace: SimulationEvent[];
  private frameEventPairs: FrameEventPair[];
  private corruptionTimeByTransmission: Map<Transmission, number>;

  constructor(trace: SimulationEvent[]) {
    this.trace = trace;

    const txStartEvents = this.trace.filter(isEventOfKind(SIMULATION_EVENT.PHYSICAL_TX_START));
    const rxEndEventByTransmission = new Map(
      this.trace
        .filter(isEventOfKind(SIMULATION_EVENT.PHYSICAL_RX_END))
        .map((event) => [event.data.transmission, event]),
    );

    this.frameEventPairs = txStartEvents.map((txStartEvent) => {
      const rxEndEvent = rxEndEventByTransmission.get(txStartEvent.data.transmission);

      if (!rxEndEvent) {
        return null;
      }

      return [txStartEvent, rxEndEvent] as const;
    }).filter(notNull);

    this.corruptionTimeByTransmission = new Map(
      this.trace
        .filter(isEventOfKind(SIMULATION_EVENT.PHYSICAL_CORRUPTION))
        .map((event) => [event.data.transmission, event.time]),
    );
  }

  snapshotAt(time: number): Snapshot {
    return {
      framesInFlightByLinkId: this.findFramesInFlight(time),
    };
  }

  private findFramesInFlight(time: number): Map<number, FrameInFlight[]> {
    const inFlightEventPairs = this.frameEventPairs.filter(([txStartEvent, rxEndEvent]) => (
      txStartEvent.time <= time && time < rxEndEvent.time
    ));

    const framesInFlight = inFlightEventPairs.reduce((acc, eventPair) => {
      const [txStartEvent, rxEndEvent] = eventPair;
      const { transmission } = txStartEvent.data;
      const { source, destination } = transmission;

      const link = source.getLinkTo(destination);

      if (!acc.has(link.id)) {
        acc.set(link.id, []);
      }

      const progress = (time - txStartEvent.time) / (rxEndEvent.time - txStartEvent.time);
      const corruptionTime = this.corruptionTimeByTransmission.get(transmission);

      acc.get(link.id)!.push({
        id: String(txStartEvent.serial),
        transmission,
        progress,
        isCorrupted: corruptionTime !== undefined && corruptionTime <= time,
      });

      return acc;
    }, new Map<number, FrameInFlight[]>());

    return framesInFlight;
  }
}
