import { dispatchTransportActions } from '@/modules/simulation/events/handlers/transport/dispatchTransportActions';
import type {
  SIMULATION_EVENT,
  SimulationEvent,
} from '@/modules/simulation/events/SimulationEvent';
import type { Simulation } from '@/modules/simulation/Simulation';

export function handleTransportTimeout(
  event: SimulationEvent<typeof SIMULATION_EVENT.TRANSPORT_TIMEOUT>,
  simulation: Simulation,
) {
  const { host, timerId } = event.data;

  const actions = host.transportProtocol.onTimeout(timerId);

  dispatchTransportActions(actions, host, simulation);
}
