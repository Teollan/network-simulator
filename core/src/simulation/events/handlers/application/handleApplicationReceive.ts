import type {
  SIMULATION_EVENT,
  SimulationEvent,
} from '@netsim/core/simulation/events/SimulationEvent';
import type { Simulation } from '@netsim/core/simulation/Simulation';

export function handleApplicationReceive(
  _: SimulationEvent<typeof SIMULATION_EVENT.APPLICATION_RECEIVE>,
  __: Simulation,
) {
  // TODO: do something...
}
