import { dispatchDataLinkActions } from '@netsim/core/simulation/events/handlers/data-link/dispatchDataLinkActions';
import type {
  SIMULATION_EVENT,
  SimulationEvent,
} from '@netsim/core/simulation/events/SimulationEvent';
import type { Simulation } from '@netsim/core/simulation/Simulation';

export function handleDataLinkTimeout(
  event: SimulationEvent<typeof SIMULATION_EVENT.DATA_LINK_TIMEOUT>,
  simulation: Simulation,
) {
  const { host, timerId } = event.data;

  const actions = host.dataLinkProtocol.onTimeout(timerId);

  dispatchDataLinkActions(actions, host, simulation);
}
