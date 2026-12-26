import type { Transmission } from '@netsim/core/protocol/physical/impl/SimulationPhysicalProtocol/SimulationPhysicalProtocol.transmission';
import {
  isEventOfKind,
  SIMULATION_EVENT,
  type SimulationEvent,
} from '@netsim/core/simulation/events/SimulationEvent';
import { exists } from '@netsim/core/util/functional';

export interface FrameInFlight {
  id: string;
  transmission: Transmission;
  progress: number; // 0 to 1
  isCorrupted: boolean;
}

export interface Snapshot {
  framesInFlightByLinkId: Map<number, FrameInFlight[]>
  bufferSizesByLinkId: Map<number, Record<string, number>> // frames waiting, by the sending node's id
}

type BufferChangeEvent = SimulationEvent<typeof SIMULATION_EVENT.BUFFER_CHANGE>;

type FrameEventPair = readonly [
  SimulationEvent<typeof SIMULATION_EVENT.PHYSICAL_TX_START>,
  SimulationEvent<typeof SIMULATION_EVENT.PHYSICAL_RX_END>,
];

export class Timeline {
  private trace: SimulationEvent[];
  private frameEventPairs: FrameEventPair[];
  private corruptionTimeByTransmission: Map<Transmission, number>;
  private bufferChangesByLinkId: Map<number, Map<number, BufferChangeEvent[]>>; // then by the sending node's id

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
    }).filter(exists);

    this.corruptionTimeByTransmission = new Map(
      this.trace
        .filter(isEventOfKind(SIMULATION_EVENT.PHYSICAL_CORRUPTION))
        .map((event) => [event.data.transmission, event.time]),
    );

    this.bufferChangesByLinkId = this.groupBufferChanges();
  }

  snapshotAt(time: number): Snapshot {
    return {
      framesInFlightByLinkId: this.findFramesInFlight(time),
      bufferSizesByLinkId: this.findBufferSizes(time),
    };
  }

  private groupBufferChanges(): Map<number, Map<number, BufferChangeEvent[]>> {
    const changesByLinkId = new Map<number, Map<number, BufferChangeEvent[]>>();

    for (const event of this.trace.filter(isEventOfKind(SIMULATION_EVENT.BUFFER_CHANGE))) {
      const { protocol: { host }, peer } = event.data;
      const link = host.getLinkTo(peer);

      const changesByNodeId = changesByLinkId.get(link.id) ?? new Map<number, BufferChangeEvent[]>();
      const changes = changesByNodeId.get(host.id) ?? [];

      changes.push(event);
      changesByNodeId.set(host.id, changes);
      changesByLinkId.set(link.id, changesByNodeId);
    }

    return changesByLinkId;
  }

  private findBufferSizes(time: number): Map<number, Record<string, number>> {
    const sizesByLinkId = new Map<number, Record<string, number>>();

    for (const [linkId, changesByNodeId] of this.bufferChangesByLinkId) {
      const sizes: Record<string, number> = {};

      for (const [nodeId, changes] of changesByNodeId) {
        const lastChange = changes.findLast((event) => event.time <= time);

        if (lastChange) {
          sizes[nodeId] = lastChange.data.length;
        }
      }

      sizesByLinkId.set(linkId, sizes);
    }

    return sizesByLinkId;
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
