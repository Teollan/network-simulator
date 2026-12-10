import {
  SIMULATION_EVENT,
  type SimulationEvent,
} from '@netsim/core/simulation/events/SimulationEvent';
import type { Simulation } from '@netsim/core/simulation/Simulation';
import { dispatchNetworkActions } from '@netsim/core/simulation/events/handlers/network/dispatchNetworkActions';

export function handleNetworkSend(
  event: SimulationEvent<typeof SIMULATION_EVENT.NETWORK_SEND>,
  simulation: Simulation,
) {
  const { host, data } = event.data;

  const actions = host.networkProtocol.onSend(data, { topology: simulation.network });

  dispatchNetworkActions(actions, host, simulation);
}
