import type {
  SIMULATION_EVENT,
  SimulationEvent,
} from '@/modules/simulation/events/SimulationEvent';
import type { Simulation } from '@/modules/simulation/Simulation';

export function handleNetworkDrop(
  _event: SimulationEvent<typeof SIMULATION_EVENT.NETWORK_DROP>,
  _simulation: Simulation,
) {
  // TODO: do something...
}
