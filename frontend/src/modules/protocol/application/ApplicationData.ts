import type { StatefulNode } from '@/modules/simulation/state/StatefulNode';

export interface ApplicationData {
  id: number;
  length: number; // bytes
  isLast?: boolean
}

export interface ApplicationMessage {
  source: StatefulNode;
  destination: StatefulNode;
  protocol: 'unreliable' | 'reliable';
  data: ApplicationData;
}


