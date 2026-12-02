import {
  SIMULATION_EVENT,
  type SimulationEvent,
} from '@km/core/simulation/events/SimulationEvent';
import type { Simulation } from '@km/core/simulation/Simulation';
import {
  BANDWIDTH_FACTOR,
  PROPAGATION_DELAY_BY_MEDIUM,
} from '@km/core/simulation/simulation.constants';
import { countBits } from '@km/core/traffic/traffic.helpers';

export function handlePhysicalTxStart(
  event: SimulationEvent<typeof SIMULATION_EVENT.PHYSICAL_TX_START>,
  simulation: Simulation,
) {
  const { frame } = event.data;

  const link = frame.source.getLinkTo(frame.destination);

  const bits = countBits(frame);
  const bandwidth = BANDWIDTH_FACTOR / link.weight;

  simulation.schedule({
    kind: SIMULATION_EVENT.PHYSICAL_TX_END,
    data: { frame },
    eta: bits / bandwidth,
  });

  simulation.schedule({
    kind: SIMULATION_EVENT.PHYSICAL_RX_START,
    data: { frame },
    eta: PROPAGATION_DELAY_BY_MEDIUM[link.medium],
  });
}
