import {
  SIMULATION_EVENT,
  type SimulationEvent,
} from '@netsim/core/simulation/events/SimulationEvent';
import type { Simulation } from '@netsim/core/simulation/Simulation';
import {
  BANDWIDTH_FACTOR,
  PROPAGATION_DELAY_BY_MEDIUM,
} from '@netsim/core/simulation/simulation.constants';

export function handlePhysicalTxStart(
  event: SimulationEvent<typeof SIMULATION_EVENT.PHYSICAL_TX_START>,
  simulation: Simulation,
) {
  const { transmission } = event.data;

  const link = transmission.source.getLinkTo(transmission.destination);

  const bits = transmission.length * 8;
  const bandwidth = BANDWIDTH_FACTOR / link.weight;

  simulation.schedule({
    kind: SIMULATION_EVENT.PHYSICAL_TX_END,
    data: { transmission },
    eta: bits / bandwidth,
  });

  simulation.schedule({
    kind: SIMULATION_EVENT.PHYSICAL_RX_START,
    data: { transmission },
    eta: PROPAGATION_DELAY_BY_MEDIUM[link.medium],
  });
}
