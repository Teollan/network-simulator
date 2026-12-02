import { dispatchTransportActions } from '@/modules/simulation/events/handlers/transport/dispatchTransportActions';
import type {
  SIMULATION_EVENT,
  SimulationEvent,
} from '@/modules/simulation/events/SimulationEvent';
import type { Simulation } from '@/modules/simulation/Simulation';

export function handleTransportReceive(
  event: SimulationEvent<typeof SIMULATION_EVENT.TRANSPORT_RECEIVE>,
  simulation: Simulation,
) {
  const { host, data } = event.data;

  const actions = host.transportProtocol.onReceive(data);

  dispatchTransportActions(actions, host, simulation);
}
