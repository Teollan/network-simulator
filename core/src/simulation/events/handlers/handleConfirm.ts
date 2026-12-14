import type {
  SIMULATION_EVENT,
  SimulationEvent,
} from '@netsim/core/simulation/events/SimulationEvent';
import type { Simulation } from '@netsim/core/simulation/Simulation';

export function handleConfirm(
  event: SimulationEvent<typeof SIMULATION_EVENT.CONFIRM>,
  simulation: Simulation,
) {
  const { protocol, confirm } = event.data;

  if (!protocol.onConfirm) {
    throw Error(`Confirm sent to ${protocol.id}, which does not handle confirms!`);
  }

  simulation.schedule(...protocol.onConfirm(confirm));
}
