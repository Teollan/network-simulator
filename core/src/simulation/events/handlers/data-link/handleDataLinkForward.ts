import { dispatchDataLinkActions } from '@netsim/core/simulation/events/handlers/data-link/dispatchDataLinkActions';
import type {
  SIMULATION_EVENT,
  SimulationEvent,
} from '@netsim/core/simulation/events/SimulationEvent';
import type { Simulation } from '@netsim/core/simulation/Simulation';

export function handleDataLinkForward(
  event: SimulationEvent<typeof SIMULATION_EVENT.DATA_LINK_FORWARD>,
  simulation: Simulation,
) {
  const { host, next, data } = event.data;

  const actions = host.dataLinkProtocol.onSend(data, next);

  dispatchDataLinkActions(actions, host, simulation);
}
