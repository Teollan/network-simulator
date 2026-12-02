import type { NetworkAction } from '@/modules/protocol/network/NetworkAction';
import type { NetworkData } from '@/modules/protocol/network/NetworkData';
import type { TransportData } from '@/modules/protocol/transport/TransportData';
import type { StatefulNetwork } from '@/modules/simulation/state/StatefulNetwork';
import type { StatefulNode } from '@/modules/simulation/state/StatefulNode';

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
