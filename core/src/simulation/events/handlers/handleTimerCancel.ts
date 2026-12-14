import {
  SIMULATION_EVENT,
  type SimulationEvent,
} from '@netsim/core/simulation/events/SimulationEvent';
import type { Simulation } from '@netsim/core/simulation/Simulation';

export function handleTimerCancel(
  event: SimulationEvent<typeof SIMULATION_EVENT.TIMER_CANCEL>,
  simulation: Simulation,
) {
  const { protocol, timerId } = event.data;

  simulation.cancel(SIMULATION_EVENT.TIMER, ({ data }) => (
    data.protocol === protocol && data.timerId === timerId
  ));
}
