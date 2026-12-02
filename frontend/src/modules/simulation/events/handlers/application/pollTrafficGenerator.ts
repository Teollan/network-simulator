import {
  SIMULATION_EVENT,
  type SimulationEvent,
} from '@/modules/simulation/events/SimulationEvent';
import type { Simulation } from '@/modules/simulation/Simulation';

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
