import type {
  SIMULATION_EVENT,
  SimulationEvent,
} from '@netsim/core/simulation/events/SimulationEvent';
import type { Simulation } from '@netsim/core/simulation/Simulation';

export function handleIndication(
  event: SimulationEvent<typeof SIMULATION_EVENT.INDICATION>,
  simulation: Simulation,
) {
  const { protocol, indication } = event.data;

  if (!protocol.onIndication) {
    throw Error(`Indication sent to ${protocol.id}, which does not handle indications!`);
  }

  simulation.schedule(...protocol.onIndication(indication));
}
