import { dispatchTransportActions } from '@km/core/simulation/events/handlers/transport/dispatchTransportActions';
import type {
  SIMULATION_EVENT,
  SimulationEvent,
} from '@km/core/simulation/events/SimulationEvent';
import type { Simulation } from '@km/core/simulation/Simulation';

export function handleTransportSend(
  event: SimulationEvent<typeof SIMULATION_EVENT.TRANSPORT_SEND>,
  simulation: Simulation,
) {
  const { source } = event.data;

  const actions = source.transportProtocol.onSend(event.data);

  dispatchTransportActions(actions, source, simulation);
}
