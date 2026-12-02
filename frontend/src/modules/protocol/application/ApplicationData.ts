import type { TransportProtocolKind } from '@/modules/protocol/transport/TransportData';
import type { StatefulNode } from '@/modules/simulation/state/StatefulNode';

export interface ApplicationData {
  id: number;
  length: number; // bytes
  isLast?: boolean
}

export interface ApplicationMessage {
  source: StatefulNode;
  destination: StatefulNode;
  protocol: TransportProtocolKind;
  data: ApplicationData;
}


