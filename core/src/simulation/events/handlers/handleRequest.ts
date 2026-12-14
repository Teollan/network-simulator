import type {
  SIMULATION_EVENT,
  SimulationEvent,
} from '@netsim/core/simulation/events/SimulationEvent';
import type { Simulation } from '@netsim/core/simulation/Simulation';

export function handleRequest(
  event: SimulationEvent<typeof SIMULATION_EVENT.REQUEST>,
  simulation: Simulation,
) {
  const { protocol, request } = event.data;

  simulation.schedule(...protocol.onRequest(request));
}
