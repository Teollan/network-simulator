import type { SimulationPhysicalLowerBoundary } from '@netsim/core/protocol/physical/impl/SimulationPhysicalProtocol/SimulationPhysicalProtocol.services';
import type {
  Protocol,
  Service,
} from '@netsim/core/protocol/Protocol';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';

// The physical protocol a node runs at its end of a line, for the medium to deliver to.
// TODO: read it off the node's stack once nodes hold the new protocols
export function physicalProtocolOf(node: StatefulNode): Protocol<Service, SimulationPhysicalLowerBoundary> {
  return (node as unknown as { physicalProtocol: Protocol<Service, SimulationPhysicalLowerBoundary> }).physicalProtocol;
}
