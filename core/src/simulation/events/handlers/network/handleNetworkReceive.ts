import { dispatchNetworkActions } from '@netsim/core/simulation/events/handlers/network/dispatchNetworkActions';
import {
  SIMULATION_EVENT,
  type SimulationEvent,
} from '@netsim/core/simulation/events/SimulationEvent';
import type { Simulation } from '@netsim/core/simulation/Simulation';

export function handleNetworkReceive(
  event: SimulationEvent<typeof SIMULATION_EVENT.NETWORK_RECEIVE>,
  simulation: Simulation,
) {
  const { host, previous, data } = event.data;

  const actions = host.networkProtocol.onReceive(data, { previous });

  dispatchNetworkActions(actions, host, simulation);
}
