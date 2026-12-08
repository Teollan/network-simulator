import {
  PACKET_DROP_REASON,
  SIMULATION_EVENT,
  type SimulationEvent,
} from '@netsim/core/simulation/events/SimulationEvent';
import type { Simulation } from '@netsim/core/simulation/Simulation';

export function handleDataLinkReceive(
  event: SimulationEvent<typeof SIMULATION_EVENT.DATA_LINK_RECEIVE>,
  simulation: Simulation,
) {
  const { frame } = event.data;

  if (frame.isCorrupted) {
    simulation.schedule({
      kind: SIMULATION_EVENT.NETWORK_DROP,
      data: {
        host: frame.destination,
        data: frame.data,
        reason: PACKET_DROP_REASON.CORRUPTED,
      },
      eta: 0,
    });

    return;
  }

  simulation.schedule({
    kind: SIMULATION_EVENT.NETWORK_RECEIVE,
    data: {
      host: frame.destination,
      previous: frame.source,
      data: frame.data,
    },
    eta: 0,
  });
}
