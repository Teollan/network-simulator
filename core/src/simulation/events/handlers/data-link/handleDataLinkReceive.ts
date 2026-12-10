import { dispatchDataLinkActions } from '@netsim/core/simulation/events/handlers/data-link/dispatchDataLinkActions';
import type {
  SIMULATION_EVENT,
  SimulationEvent,
} from '@netsim/core/simulation/events/SimulationEvent';
import type { Simulation } from '@netsim/core/simulation/Simulation';

export function handleDataLinkReceive(
  event: SimulationEvent<typeof SIMULATION_EVENT.DATA_LINK_RECEIVE>,
  simulation: Simulation,
) {
  const { frame } = event.data;
  const host = frame.destination;

  const actions = host.dataLinkProtocol.onReceive(frame);

  dispatchDataLinkActions(actions, host, simulation);
}
