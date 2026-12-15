import type { SimulationPhysicalLowerBoundary } from '@netsim/core/protocol/physical/impl/SimulationPhysicalProtocol/SimulationPhysicalProtocol.services';
import type {
  Protocol,
  Service,
} from '@netsim/core/protocol/Protocol';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';

export interface Transmission {
  sender: Protocol<Service, SimulationPhysicalLowerBoundary>;
  source: StatefulNode;
  destination: StatefulNode;
  frame: unknown;
  length: number; // bytes
  corrupted: boolean;
}
