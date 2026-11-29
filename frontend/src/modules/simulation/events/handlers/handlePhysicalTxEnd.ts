import { LINK_TYPE } from '@/modules/network/Link';
import {
  SIMULATION_EVENT_KIND,
  type SimulationEvent,
} from '@/modules/simulation/events/SimulationEvent';
import type { Simulation } from '@/modules/simulation/Simulation';
import { PROPAGATION_DELAY_BY_MEDIUM } from '@/modules/simulation/simulation.constants';

export function handlePhysicalTxEnd(
  event: SimulationEvent<typeof SIMULATION_EVENT_KIND.PHYSICAL_TX_END>,
  simulation: Simulation,
) {
  const { frame } = event.data;
  const { source, destination } = frame;

  const link = frame.source.getLinkTo(frame.destination);

  // A full-duplex direction is free as soon as the last bit is on the wire
  if (link.type === LINK_TYPE.FULL_DUPLEX) {
    simulation.schedule({
      kind: SIMULATION_EVENT_KIND.DATA_LINK_PUMP,
      data: {
        source,
        destination,
        listenBeforeTalk: false,
      },
      eta: 0,
    });
  }

  if (simulation.gremlin.rollForCorruption(frame)) {
    simulation.schedule({
      kind: SIMULATION_EVENT_KIND.PHYSICAL_CORRUPTION,
      data: { frame },
      eta: simulation.gremlin.pickWaitTime(PROPAGATION_DELAY_BY_MEDIUM[link.medium]),
    });
  }

  simulation.schedule({
    kind: SIMULATION_EVENT_KIND.PHYSICAL_RX_END,
    data: { frame },
    eta: PROPAGATION_DELAY_BY_MEDIUM[link.medium],
  });
}
