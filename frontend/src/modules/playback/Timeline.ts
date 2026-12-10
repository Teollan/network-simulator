import {
  isEventOfKind,
  SIMULATION_EVENT,
  type SimulationEvent,
} from '@netsim/core/simulation/events/SimulationEvent';
import type { DataLinkData } from '@netsim/core/protocol/data-link/DataLinkData';
import { notNull } from '@netsim/core/util/functional';

export interface FrameInFlight {
  frame: DataLinkData;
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
  private corruptionTimeByFrame: Map<DataLinkData, number>;

  constructor(trace: SimulationEvent[]) {
    this.trace = trace;

    const txStartEvents = this.trace.filter(isEventOfKind(SIMULATION_EVENT.PHYSICAL_TX_START));
    const rxEndEventByFrame = new Map(
      this.trace
        .filter(isEventOfKind(SIMULATION_EVENT.PHYSICAL_RX_END))
        .map((event) => [event.data.frame, event]),
    );

    this.frameEventPairs = txStartEvents.map((txStartEvent) => {
      const rxEndEvent = rxEndEventByFrame.get(txStartEvent.data.frame);

      if (!rxEndEvent) {
        return null;
      }

      return [txStartEvent, rxEndEvent] as const;
    }).filter(notNull);

    this.corruptionTimeByFrame = new Map(
      this.trace
        .filter(isEventOfKind(SIMULATION_EVENT.PHYSICAL_CORRUPTION))
        .map((event) => [event.data.frame, event.time]),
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
      const { frame } = txStartEvent.data;
      const { source, destination } = txStartEvent.data.frame;

      const link = source.getLinkTo(destination);

      if (!acc.has(link.id)) {
        acc.set(link.id, []);
      }

      const progress = (time - txStartEvent.time) / (rxEndEvent.time - txStartEvent.time);
      const corruptionTime = this.corruptionTimeByFrame.get(frame);

      acc.get(link.id)!.push({
        frame,
        progress,
        isCorrupted: corruptionTime !== undefined && corruptionTime <= time,
      });

      return acc;
    }, new Map<number, FrameInFlight[]>());

    return framesInFlight;
  }
}
