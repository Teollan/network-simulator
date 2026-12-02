import {
  SIMULATION_EVENT,
  type SimulationEvent,
} from '@/modules/simulation/events/SimulationEvent';

export interface TraceSummary {
  eventCount: number;
  deliveredCount: number;
  droppedCount: number;
}

export const summarizeTrace = (trace: SimulationEvent[]): TraceSummary => {
  let deliveredCount = 0;
  let droppedCount = 0;

  for (const event of trace) {
    if (event.kind === SIMULATION_EVENT.NETWORK_DROP) {
      droppedCount++;
    }

    if (
      event.kind === SIMULATION_EVENT.NETWORK_RECEIVE
      && event.data.data.destination === event.data.host
    ) {
      deliveredCount++;
    }
  }

  return {
    eventCount: trace.length,
    deliveredCount,
    droppedCount,
  };
};
