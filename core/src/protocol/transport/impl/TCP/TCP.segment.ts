import type { ApplicationData } from '@netsim/core/protocol/application/impl/SimulationApplicationProtocol/SimulationApplicationProtocol.data';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';

export interface TcpSegment {
  source: StatefulNode;
  destination: StatefulNode;
  sequence: number;
  acknowledgement: number;
  flags: {
    syn: boolean,
    ack: boolean,
    fin: boolean,
  };
  data?: ApplicationData;
}
