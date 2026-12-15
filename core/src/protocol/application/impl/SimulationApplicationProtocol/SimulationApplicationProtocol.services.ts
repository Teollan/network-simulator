import type { ApplicationData } from '@netsim/core/protocol/application/impl/SimulationApplicationProtocol/SimulationApplicationProtocol.data';
import type { Operation } from '@netsim/core/protocol/Protocol';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';

export interface SimulationApplicationUpperBoundary {
  request: never;
  indication: never;
  response: never;
  confirm: never;
}

export interface SimulationApplicationLowerBoundary {
  request: Operation<ApplicationData, {
    source: StatefulNode;
    destination: StatefulNode;
    length: number; // bytes
  }>;
  indication: Operation<ApplicationData, {
    previous: StatefulNode;
  }>;
  response: never;
  confirm: never;
}
