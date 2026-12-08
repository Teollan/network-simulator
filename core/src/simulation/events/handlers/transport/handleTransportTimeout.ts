import { dispatchTransportActions } from '@netsim/core/simulation/events/handlers/transport/dispatchTransportActions';
import type {
  SIMULATION_EVENT,
  SimulationEvent,
} from '@netsim/core/simulation/events/SimulationEvent';
import type { Simulation } from '@netsim/core/simulation/Simulation';

export function handleTransportTimeout(
  event: SimulationEvent<typeof SIMULATION_EVENT.TRANSPORT_TIMEOUT>,
  simulation: Simulation,
) {
  const { host, timerId } = event.data;

  const actions = host.transportProtocol.onTimeout(timerId);

  dispatchTransportActions(actions, host, simulation);
}
