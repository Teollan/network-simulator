import type { NetworkAction } from '@km/core/protocol/network/NetworkAction';
import type { NetworkData } from '@km/core/protocol/network/NetworkData';
import type { TransportData } from '@km/core/protocol/transport/TransportData';
import type { StatefulNetwork } from '@km/core/simulation/state/StatefulNetwork';
import type { StatefulNode } from '@km/core/simulation/state/StatefulNode';

export interface NetworkRoutingContext {
  previous: StatefulNode | null;
  topology: StatefulNetwork;
}

export interface NetworkReceptionContext {
  previous: StatefulNode | null;
}

export interface NetworkProtocol {
  onSend(data: TransportData): NetworkAction[];
  onRoute(data: NetworkData, ctx: NetworkRoutingContext): NetworkAction[];
  onReceive(data: NetworkData, ctx: NetworkReceptionContext): NetworkAction[];
}
