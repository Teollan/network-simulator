import {
  TRANSPORT_ACTION,
  type TransportAction,
} from '@netsim/core/protocol/transport/TransportAction';
import { SIMULATION_EVENT } from '@netsim/core/simulation/events/SimulationEvent';
import type { Simulation } from '@netsim/core/simulation/Simulation';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';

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
        simulation.cancel(SIMULATION_EVENT.TRANSPORT_TIMEOUT, ({ data }) => (
          data.host === host && data.timerId === action.timerId
        ));
        break;
    }
  }
}
