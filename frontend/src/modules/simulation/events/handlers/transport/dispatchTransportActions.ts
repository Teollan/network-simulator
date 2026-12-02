import {
  TRANSPORT_ACTION,
  type TransportAction,
} from '@/modules/protocol/transport/TransportAction';
import { SIMULATION_EVENT } from '@/modules/simulation/events/SimulationEvent';
import type { Simulation } from '@/modules/simulation/Simulation';
import type { StatefulNode } from '@/modules/simulation/state/StatefulNode';

export function dispatchTransportActions(
  actions: TransportAction[],
  host: StatefulNode,
  simulation: Simulation,
) {
  for (const action of actions) {
    switch (action.kind) {
      case TRANSPORT_ACTION.SEND:
        simulation.schedule({
          kind: SIMULATION_EVENT.NETWORK_SEND,
          data: {
            host,
            data: action.data,
          },
          eta: 0,
        });
        break;

      case TRANSPORT_ACTION.RECEIVE:
        simulation.schedule({
          kind: SIMULATION_EVENT.APPLICATION_RECEIVE,
          data: {
            thisNode: host,
            message: action.data,
          },
          eta: 0,
        });
        break;

      case TRANSPORT_ACTION.TIMER_START:
        simulation.schedule({
          kind: SIMULATION_EVENT.TRANSPORT_TIMEOUT,
          data: {
            host,
            timerId: action.timerId,
          },
          eta: action.time,
        });
        break;

      case TRANSPORT_ACTION.TIMER_CANCEL:
        // TODO: cancel timeout event
        // simulation.cancel({
        //   kind: SIMULATION_EVENT.TRANSPORT_TIMEOUT,
        //   data: { timerId: action.timerId },
        //   reason: 'Received ACK',
        // });
        break;
    }
  }
}
