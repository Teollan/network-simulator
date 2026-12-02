import {
  NETWORK_ACTION,
  type NetworkAction,
} from '@km/core/protocol/network/NetworkAction';
import { SIMULATION_EVENT } from '@km/core/simulation/events/SimulationEvent';
import type { Simulation } from '@km/core/simulation/Simulation';
import { ROUTING_DELAY } from '@km/core/simulation/simulation.constants';
import type { StatefulNode } from '@km/core/simulation/state/StatefulNode';

export function dispatchNetworkActions(
  actions: NetworkAction[],
  host: StatefulNode,
  simulation: Simulation,
) {
  for (const action of actions) {
    switch (action.kind) {
      case NETWORK_ACTION.FORWARD:
        simulation.schedule({
          kind: SIMULATION_EVENT.DATA_LINK_FORWARD,
          data: {
            frame: {
              data: action.data,
              source: host,
              destination: action.next,
              isCorrupted: false,
            },
          },
          eta: ROUTING_DELAY,
        });
        break;

      case NETWORK_ACTION.ROUTE:
        simulation.schedule({
          kind: SIMULATION_EVENT.NETWORK_ROUTE,
          data: {
            host,
            previous: action.previous,
            data: action.data,
          },
          eta: 0,
        });
        break;

      case NETWORK_ACTION.DROP:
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

      case NETWORK_ACTION.RECEIVE:
        simulation.schedule({
          kind: SIMULATION_EVENT.TRANSPORT_RECEIVE,
          data: {
            host,
            data: action.data,
          },
          eta: 0,
        });
        break;
    }
  }
}
