import { LINK_TYPE } from '@/modules/network/Link';
import {
  SIMULATION_EVENT_KIND,
  type SimulationEvent,
} from '@/modules/simulation/events/SimulationEvent';
import type { Simulation } from '@/modules/simulation/Simulation';

export function handlePhysicalRxEnd(
  event: SimulationEvent<typeof SIMULATION_EVENT_KIND.PHYSICAL_RX_END>,
  simulation: Simulation,
) {
  const { frame } = event.data;
  const { source, destination } = frame;

  const link = source.getLinkTo(destination);

  simulation.schedule({
    kind: SIMULATION_EVENT_KIND.DATA_LINK_RECEIVE,
    data: { frame },
    eta: 0,
  });

  // A half-duplex line is free only once the signal has cleared it
  if (link.type === LINK_TYPE.HALF_DUPLEX) {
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
}
