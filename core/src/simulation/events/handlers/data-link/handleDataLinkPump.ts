import { LINK_TYPE } from '@netsim/core/network/Link';
import {
  SIMULATION_EVENT,
  type SimulationEvent,
} from '@netsim/core/simulation/events/SimulationEvent';
import type { Simulation } from '@netsim/core/simulation/Simulation';
import { TURNAROUND_DELAY } from '@netsim/core/simulation/simulation.constants';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';
import type { Frame } from '@netsim/core/traffic/Frame';

interface NextTransmission {
  frame: Frame;
  delay: number;
}

export function handleDataLinkPump(
  event: SimulationEvent<typeof SIMULATION_EVENT.DATA_LINK_PUMP>,
  simulation: Simulation,
) {
  const { source, destination, listenBeforeTalk } = event.data;

  const link = source.getLinkTo(destination);

  if (listenBeforeTalk && link.isBusy) {
    // Naming reads like it always pumps, but it may not:
    // both ends of a shared half-duplex line can request it at the same moment,
    // and the loser finds the line busy and defers, like carrier sense in CSMA.
    // Its frame stays buffered and the handover pump picks it up later.
    return;
  }

  const next = !listenBeforeTalk && link.type === LINK_TYPE.HALF_DUPLEX
    ? pickHalfDuplexHandover(source, destination)
    : pickSameDirection(source, destination);

  if (!next) {
    link.isBusy = false;

    return;
  }

  link.isBusy = true;

  simulation.schedule({
    kind: SIMULATION_EVENT.PHYSICAL_TX_START,
    data: { frame: next.frame },
    eta: next.delay,
  });
}

function pickSameDirection(
  source: StatefulNode,
  destination: StatefulNode,
): NextTransmission | null {
  const sameDirectionFrame = source.getBufferTo(destination).pop();

  if (!sameDirectionFrame) {
    return null;
  }

  return {
    frame: sameDirectionFrame,
    delay: 0,
  };
}

// Turn-taking: the other side goes first if it has frames waiting,
// paying the turnaround for both ends to switch between transmit and receive
function pickHalfDuplexHandover(
  source: StatefulNode,
  destination: StatefulNode,
): NextTransmission | null {
  const oppositeDirectionFrame = destination.getBufferTo(source).pop();

  if (oppositeDirectionFrame) {
    return {
      frame: oppositeDirectionFrame,
      delay: TURNAROUND_DELAY,
    };
  }

  return pickSameDirection(source, destination);
}
