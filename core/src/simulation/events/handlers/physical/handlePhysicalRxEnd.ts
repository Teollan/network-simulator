import { LINK_TYPE } from '@netsim/core/network/Link';
import type {
  SIMULATION_EVENT,
  SimulationEvent,
} from '@netsim/core/simulation/events/SimulationEvent';
import {
  makeIndicationEvent,
  makeTimerEvent,
} from '@netsim/core/simulation/events/SimulationEvent.helpers';
import type { Simulation } from '@netsim/core/simulation/Simulation';

export function handlePhysicalRxEnd(
  event: SimulationEvent<typeof SIMULATION_EVENT.PHYSICAL_RX_END>,
  simulation: Simulation,
) {
  const { transmission } = event.data;
  const { sender, receiver, source, destination, frame, length, corrupted, lineTimerId } = transmission;

  const link = source.getLinkTo(destination);

  simulation.schedule(makeIndicationEvent(receiver, {
    data: frame,
    context: {
      previous: source,
      length,
      corrupted,
    },
  }));

  // A half-duplex line is free only once the signal has cleared it
  if (link.type === LINK_TYPE.HALF_DUPLEX) {
    simulation.schedule(makeTimerEvent(sender, lineTimerId, 0));
  }
}
