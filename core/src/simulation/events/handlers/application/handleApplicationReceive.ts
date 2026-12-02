import type {
  SIMULATION_EVENT,
  SimulationEvent,
} from '@km/core/simulation/events/SimulationEvent';
import type { Simulation } from '@km/core/simulation/Simulation';

export function handleApplicationReceive(
  _: SimulationEvent<typeof SIMULATION_EVENT.APPLICATION_RECEIVE>,
  __: Simulation,
) {
  // TODO: do something...
}
