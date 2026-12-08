import { LINK_TYPE } from '@netsim/core/network/Link';
import {
  SIMULATION_EVENT,
  type SimulationEvent,
} from '@netsim/core/simulation/events/SimulationEvent';
import type { Simulation } from '@netsim/core/simulation/Simulation';

export function handlePhysicalRxEnd(
  event: SimulationEvent<typeof SIMULATION_EVENT.PHYSICAL_RX_END>,
  simulation: Simulation,
) {
  const { frame } = event.data;
  const { source, destination } = frame;

  const link = source.getLinkTo(destination);

  simulation.schedule({
    kind: SIMULATION_EVENT.DATA_LINK_RECEIVE,
    data: { frame },
    eta: 0,
  });

  // A half-duplex line is free only once the signal has cleared it
  if (link.type === LINK_TYPE.HALF_DUPLEX) {
    simulation.schedule({
      kind: SIMULATION_EVENT.DATA_LINK_PUMP,
      data: {
        source,
        destination,
        listenBeforeTalk: false,
      },
      eta: 0,
    });
  }
}
