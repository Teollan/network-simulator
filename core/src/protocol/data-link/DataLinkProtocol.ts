import type { DataLinkAction } from '@netsim/core/protocol/data-link/DataLinkAction';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';
import type { DataLinkData } from '@netsim/core/protocol/data-link/DataLinkData';
import type { NetworkData } from '@netsim/core/protocol/network/NetworkData';

export interface DataLinkProtocol {
  onSend(packet: NetworkData, next: StatefulNode): DataLinkAction[];

  onPump(peer: StatefulNode, listenBeforeTalk: boolean): DataLinkAction[];

  onReceive(frame: DataLinkData): DataLinkAction[];
  // a timer this node started ran out
  onTimeout(timerId: number): DataLinkAction[];

  getQueueLength(peer: StatefulNode): number;
}
