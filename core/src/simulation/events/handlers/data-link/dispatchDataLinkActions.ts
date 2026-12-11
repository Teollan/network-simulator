import {
  DATA_LINK_ACTION,
  type DataLinkAction,
} from '@netsim/core/protocol/data-link/DataLinkAction';
import { SIMULATION_EVENT } from '@netsim/core/simulation/events/SimulationEvent';
import type { Simulation } from '@netsim/core/simulation/Simulation';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';

export function dispatchDataLinkActions(
  actions: DataLinkAction[],
  host: StatefulNode,
  simulation: Simulation,
) {
  for (const action of actions) {
    switch (action.kind) {
      case DATA_LINK_ACTION.PUMP:
        simulation.schedule({
          kind: SIMULATION_EVENT.DATA_LINK_PUMP,
          data: {
            source: host,
            destination: action.peer,
            listenBeforeTalk: action.listenBeforeTalk,
          },
          eta: 0,
        });
        break;

      case DATA_LINK_ACTION.TRANSMIT:
        simulation.schedule({
          kind: SIMULATION_EVENT.PHYSICAL_TX_START,
          data: { frame: action.frame },
          eta: action.delay,
        });
        break;

      case DATA_LINK_ACTION.RECEIVE:
        simulation.schedule({
          kind: SIMULATION_EVENT.NETWORK_RECEIVE,
          data: {
            host,
            previous: action.previous,
            data: action.data,
          },
          eta: 0,
        });
        break;

      case DATA_LINK_ACTION.TIMER_START:
        simulation.schedule({
          kind: SIMULATION_EVENT.DATA_LINK_TIMEOUT,
          data: {
            host: action.host,
            timerId: action.timerId,
          },
          eta: action.time,
        });
        break;

      case DATA_LINK_ACTION.TIMER_CANCEL:
        simulation.cancel(SIMULATION_EVENT.DATA_LINK_TIMEOUT, ({ data }) => (
          data.host === action.host && data.timerId === action.timerId
        ));
        break;

      case DATA_LINK_ACTION.DROP:
        simulation.schedule({
          kind: SIMULATION_EVENT.NETWORK_DROP,
          data: {
            host,
            data: action.data,
            reason: action.reason,
          },
          eta: 0,
        });
        break;
    }
  }
}
