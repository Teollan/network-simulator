import type {
  SIMULATION_EVENT,
  SimulationEvent,
} from '@/modules/simulation/events/SimulationEvent';
import type { Simulation } from '@/modules/simulation/Simulation';

export function handleApplicationReceive(
  _: SimulationEvent<typeof SIMULATION_EVENT.APPLICATION_RECEIVE>,
  __: Simulation,
) {
  // TODO: do something...
}
