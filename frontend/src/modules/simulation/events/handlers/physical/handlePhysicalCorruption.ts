import type {
  SIMULATION_EVENT,
  SimulationEvent,
} from '@/modules/simulation/events/SimulationEvent';
import type { Simulation } from '@/modules/simulation/Simulation';

export function handlePhysicalCorruption(
  event: SimulationEvent<typeof SIMULATION_EVENT.PHYSICAL_CORRUPTION>,
  _: Simulation,
) {
  const { frame } = event.data;

  frame.isCorrupted = true;
}
