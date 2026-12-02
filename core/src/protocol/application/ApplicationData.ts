import type { StatefulNode } from '@km/core/simulation/state/StatefulNode';

export interface ApplicationData {
  id: number;
  length: number; // bytes
  isLast?: boolean
}

export interface ApplicationMessage {
  source: StatefulNode;
  destination: StatefulNode;
  data: ApplicationData;
}


