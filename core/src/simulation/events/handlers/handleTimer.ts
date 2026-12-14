import type {
  SIMULATION_EVENT,
  SimulationEvent,
} from '@netsim/core/simulation/events/SimulationEvent';
import type { Simulation } from '@netsim/core/simulation/Simulation';

export function handleTimer(
  event: SimulationEvent<typeof SIMULATION_EVENT.TIMER>,
  simulation: Simulation,
) {
  const { protocol, timerId } = event.data;

  if (!protocol.onTimer) {
    throw Error(`Timer fired at ${protocol.id}, which does not handle timers!`);
  }

  simulation.schedule(...protocol.onTimer(timerId));
}
