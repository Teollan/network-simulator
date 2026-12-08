import {
  SIMULATION_EVENT,
  type SimulationEvent,
} from '@netsim/core/simulation/events/SimulationEvent';
import type { Simulation } from '@netsim/core/simulation/Simulation';

export function pollTrafficGenerator(
  event: SimulationEvent<typeof SIMULATION_EVENT.APPLICATION_SEND>,
  simulation: Simulation,
) {
  const { generator } = event.data;

  if (!generator) {
    return;
  }

  simulation.scheduleTransmission(generator);
}
