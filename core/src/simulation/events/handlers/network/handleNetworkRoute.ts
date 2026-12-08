import {
  SIMULATION_EVENT,
  type SimulationEvent,
} from '@netsim/core/simulation/events/SimulationEvent';
import type { Simulation } from '@netsim/core/simulation/Simulation';
import { dispatchNetworkActions } from '@netsim/core/simulation/events/handlers/network/dispatchNetworkActions';

export function handleNetworkRoute(
  event: SimulationEvent<typeof SIMULATION_EVENT.NETWORK_ROUTE>,
  simulation: Simulation,
) {
  const { host, previous, data } = event.data;

  const actions = host.networkProtocol.onRoute(data, {
    previous,
    topology: simulation.network,
  });

  dispatchNetworkActions(actions, host, simulation);
}
