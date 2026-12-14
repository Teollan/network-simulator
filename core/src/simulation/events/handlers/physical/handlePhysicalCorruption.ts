import type {
  SIMULATION_EVENT,
  SimulationEvent,
} from '@netsim/core/simulation/events/SimulationEvent';
import type { Simulation } from '@netsim/core/simulation/Simulation';

export function handlePhysicalCorruption(
  event: SimulationEvent<typeof SIMULATION_EVENT.PHYSICAL_CORRUPTION>,
  _: Simulation,
) {
  const { transmission } = event.data;

  transmission.corrupted = true;
}
