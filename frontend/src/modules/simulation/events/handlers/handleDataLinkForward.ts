import {
  PACKET_DROP_REASON,
  SIMULATION_EVENT_KIND,
  type SimulationEvent,
} from '@/modules/simulation/events/SimulationEvent';
import type { Simulation } from '@/modules/simulation/Simulation';

export function handleDataLinkForward(
  event: SimulationEvent<typeof SIMULATION_EVENT_KIND.DATA_LINK_FORWARD>,
  simulation: Simulation,
) {
  const { frame } = event.data;
  const { source, destination } = frame;

  const buffer = source.getBufferTo(destination);

  if (buffer.isFull()) {
    simulation.schedule({
      kind: SIMULATION_EVENT_KIND.PACKET_DROPPED,
      data: {
        packet: frame.packet,
        thisNode: source,
        reason: PACKET_DROP_REASON.BUFFER_OVERFLOW,
      },
      eta: 0,
    });

    return;
  }

  buffer.push(frame);

  simulation.schedule({
    kind: SIMULATION_EVENT_KIND.DATA_LINK_PUMP,
    data: {
      source,
      destination,
      listenBeforeTalk: true,
    },
    eta: 0,
  });
}
