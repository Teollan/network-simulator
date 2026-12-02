import type {
  TransportData,
  TransportProtocolKind,
} from '@km/core/protocol/transport/TransportData';
import type { StatefulNode } from '@km/core/simulation/state/StatefulNode';

export interface NetworkData {
  source: StatefulNode,
  destination: StatefulNode,
  id: number;
  ttl: number; // hops
  length: number; // bytes
  protocol: TransportProtocolKind;
  data: TransportData;
}
