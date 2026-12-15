import { LINK_TYPE } from '@netsim/core/network/Link';
import {
  SIMULATION_EVENT,
  type SimulationEvent,
} from '@netsim/core/simulation/events/SimulationEvent';
import { makeConfirmEvent } from '@netsim/core/simulation/events/SimulationEvent.helpers';
import type { Simulation } from '@netsim/core/simulation/Simulation';
import { PROPAGATION_DELAY_BY_MEDIUM } from '@netsim/core/simulation/simulation.constants';

export function handlePhysicalTxEnd(
  event: SimulationEvent<typeof SIMULATION_EVENT.PHYSICAL_TX_END>,
  simulation: Simulation,
) {
  const { transmission } = event.data;
  const { sender, source, destination, frame } = transmission;

  const link = source.getLinkTo(destination);

  // A full-duplex direction is free as soon as the last bit is on the wire
  if (link.type === LINK_TYPE.FULL_DUPLEX) {
    simulation.schedule(makeConfirmEvent(sender, {
      data: frame,
      context: { next: destination },
    }));
  }

  if (simulation.gremlin.rollForCorruption(transmission)) {
    simulation.schedule({
      kind: SIMULATION_EVENT.PHYSICAL_CORRUPTION,
      data: { transmission },
      eta: simulation.gremlin.pickWaitTime(PROPAGATION_DELAY_BY_MEDIUM[link.medium]),
    });
  }

  simulation.schedule({
    kind: SIMULATION_EVENT.PHYSICAL_RX_END,
    data: { transmission },
    eta: PROPAGATION_DELAY_BY_MEDIUM[link.medium],
  });
}
