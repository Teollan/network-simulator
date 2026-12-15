import { LINK_TYPE } from '@netsim/core/network/Link';
import type {
  SIMULATION_EVENT,
  SimulationEvent,
} from '@netsim/core/simulation/events/SimulationEvent';
import {
  makeConfirmEvent,
  makeIndicationEvent,
} from '@netsim/core/simulation/events/SimulationEvent.helpers';
import { physicalProtocolOf } from '@netsim/core/simulation/events/handlers/physical/physicalProtocolOf';
import type { Simulation } from '@netsim/core/simulation/Simulation';

export function handlePhysicalRxEnd(
  event: SimulationEvent<typeof SIMULATION_EVENT.PHYSICAL_RX_END>,
  simulation: Simulation,
) {
  const { transmission } = event.data;
  const { sender, source, destination, frame, length, corrupted } = transmission;

  const link = source.getLinkTo(destination);

  simulation.schedule(makeIndicationEvent(physicalProtocolOf(destination), {
    data: frame,
    context: {
      previous: source,
      length,
      corrupted,
    },
  }));

  // A half-duplex line is free only once the signal has cleared it
  if (link.type === LINK_TYPE.HALF_DUPLEX) {
    simulation.schedule(makeConfirmEvent(sender, {
      data: frame,
      context: { next: destination },
    }));
  }
}
