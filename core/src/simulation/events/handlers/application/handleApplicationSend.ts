import {
  SIMULATION_EVENT,
  type SimulationEvent,
} from '@km/core/simulation/events/SimulationEvent';
import type { Simulation } from '@km/core/simulation/Simulation';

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
