import { dispatchTransportActions } from '@netsim/core/simulation/events/handlers/transport/dispatchTransportActions';
import type {
  SIMULATION_EVENT,
  SimulationEvent,
} from '@netsim/core/simulation/events/SimulationEvent';
import type { Simulation } from '@netsim/core/simulation/Simulation';

export function handleTransportReceive(
  event: SimulationEvent<typeof SIMULATION_EVENT.TRANSPORT_RECEIVE>,
  simulation: Simulation,
) {
  const { host, data } = event.data;

  const actions = host.transportProtocol.onReceive(data);

  dispatchTransportActions(actions, host, simulation);
}
