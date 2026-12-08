import type {
  SIMULATION_EVENT,
  SimulationEvent,
} from '@netsim/core/simulation/events/SimulationEvent';
import type { Simulation } from '@netsim/core/simulation/Simulation';

export function handleNetworkDrop(
  _event: SimulationEvent<typeof SIMULATION_EVENT.NETWORK_DROP>,
  _simulation: Simulation,
) {
  // TODO: do something...
}
