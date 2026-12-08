import type {
  TransportData,
  TransportProtocolKind,
} from '@netsim/core/protocol/transport/TransportData';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';

export interface NetworkData {
  source: StatefulNode,
  destination: StatefulNode,
  id: number;
  ttl: number; // hops
  length: number; // bytes
  protocol: TransportProtocolKind;
  data: TransportData;
}
