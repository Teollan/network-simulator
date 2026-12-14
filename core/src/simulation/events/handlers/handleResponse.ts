import type {
  SIMULATION_EVENT,
  SimulationEvent,
} from '@netsim/core/simulation/events/SimulationEvent';
import type { Simulation } from '@netsim/core/simulation/Simulation';

export function handleResponse(
  event: SimulationEvent<typeof SIMULATION_EVENT.RESPONSE>,
  simulation: Simulation,
) {
  const { protocol, response } = event.data;

  if (!protocol.onResponse) {
    throw Error(`Response sent to ${protocol.id}, which does not handle responses!`);
  }

  simulation.schedule(...protocol.onResponse(response));
}
