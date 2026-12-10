import { dispatchDataLinkActions } from '@netsim/core/simulation/events/handlers/data-link/dispatchDataLinkActions';
import type {
  SIMULATION_EVENT,
  SimulationEvent,
} from '@netsim/core/simulation/events/SimulationEvent';
import type { Simulation } from '@netsim/core/simulation/Simulation';

export function handleDataLinkPump(
  event: SimulationEvent<typeof SIMULATION_EVENT.DATA_LINK_PUMP>,
  simulation: Simulation,
) {
  const { source, destination, listenBeforeTalk } = event.data;

  const actions = source.dataLinkProtocol.onPump(destination, listenBeforeTalk);

  dispatchDataLinkActions(actions, source, simulation);
}
