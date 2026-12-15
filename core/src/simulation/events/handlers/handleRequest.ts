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

  if (!protocol.onRequest) {
    throw Error(`Request sent to ${protocol.id}, which does not handle requests!`);
  }

  simulation.schedule(...protocol.onRequest(request));
}
