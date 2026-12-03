import { TraceReporter } from '@km/core/reporting/impls/TraceReporter/TraceReporter';
import {
  Simulation,
  type SimulationConfig,
} from '@km/core/simulation/Simulation';
import type { SimulationEvent } from '@km/core/simulation/events/SimulationEvent';

export interface RecordedRun {
  trace: SimulationEvent[];
  time: number;
  pendingEventCount: number;
  pendingEvents: readonly SimulationEvent[];
}

export function makeRecordedSimulation(config: SimulationConfig) {
  const recorder = new TraceReporter();

  const simulation = new Simulation({
    ...config,
    observers: [...(config.observers ?? []), recorder],
  });

  return {
    simulation,

    run(until?: number): RecordedRun {
      simulation.run(until);

      return {
        trace: recorder.report(),
        time: simulation.time,
        pendingEventCount: simulation.pendingEventCount,
        pendingEvents: simulation.pendingEvents,
      };
    },
  };
}
