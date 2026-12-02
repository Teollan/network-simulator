import {
  SIMULATION_EVENT,
  type SimulationEvent,
} from '@/modules/simulation/events/SimulationEvent';
import type { Simulation } from '@/modules/simulation/Simulation';

export function handleApplicationSend(
  event: SimulationEvent<typeof SIMULATION_EVENT.APPLICATION_SEND>,
  simulation: Simulation,
) {
  const { message } = event.data;

  simulation.schedule({
    kind: SIMULATION_EVENT.TRANSPORT_SEND,
    data: { ...message },
    eta: 0,
  });
}
