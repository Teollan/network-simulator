import {
  SIMULATION_EVENT,
  type SimulationEvent,
} from '@/modules/simulation/events/SimulationEvent';
import type { Simulation } from '@/modules/simulation/Simulation';
import { dispatchNetworkActions } from '@/modules/simulation/events/handlers/network/dispatchNetworkActions';

export function handleNetworkSend(
  event: SimulationEvent<typeof SIMULATION_EVENT.NETWORK_SEND>,
  simulation: Simulation,
) {
  const { host, data } = event.data;

  const actions = host.networkProtocol.onSend(data);

  dispatchNetworkActions(actions, host, simulation);
}
