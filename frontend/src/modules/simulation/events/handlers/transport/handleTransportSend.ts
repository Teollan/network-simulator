import { dispatchTransportActions } from '@/modules/simulation/events/handlers/transport/dispatchTransportActions';
import type {
  SIMULATION_EVENT,
  SimulationEvent,
} from '@/modules/simulation/events/SimulationEvent';
import type { Simulation } from '@/modules/simulation/Simulation';

export function handleTransportSend(
  event: SimulationEvent<typeof SIMULATION_EVENT.TRANSPORT_SEND>,
  simulation: Simulation,
) {
  const { source } = event.data;

  const actions = source.transportProtocol.onSend(event.data);

  dispatchTransportActions(actions, source, simulation);
}
