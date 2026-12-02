import type {
  TransportData,
  TransportProtocolKind,
} from '@/modules/protocol/transport/TransportData';
import type { StatefulNode } from '@/modules/simulation/state/StatefulNode';

export interface NetworkData {
  source: StatefulNode,
  destination: StatefulNode,
  id: number;
  ttl: number; // hops
  length: number; // bytes
  protocol: TransportProtocolKind;
  data: TransportData;
}
