import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';

export interface UdpDatagram<Data = unknown> {
  source: StatefulNode;
  destination: StatefulNode;
  length: number;
  data: Data;
}
