import type { NetworkAction } from '@netsim/core/protocol/network/NetworkAction';
import type { NetworkData } from '@netsim/core/protocol/network/NetworkData';
import type { TransportData } from '@netsim/core/protocol/transport/TransportData';
import type { StatefulNetwork } from '@netsim/core/simulation/state/StatefulNetwork';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';

export interface NetworkSendContext {
  topology: StatefulNetwork;
}

export interface NetworkRoutingContext {
  previous: StatefulNode | null;
  topology: StatefulNetwork;
}

export interface NetworkReceptionContext {
  previous: StatefulNode;
}

export interface NetworkProtocol {
  onSend(data: TransportData, ctx: NetworkSendContext): NetworkAction[];
  onRoute(data: NetworkData, ctx: NetworkRoutingContext): NetworkAction[];
  onReceive(data: NetworkData, ctx: NetworkReceptionContext): NetworkAction[];
}
