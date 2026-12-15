import type {
  Protocol,
  Service,
} from '@netsim/core/protocol/Protocol';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';

export type AnyProtocol = Protocol<Service, Service>;

// TODO: this is a hack to get the queue length of the data link,
// which is needed for the simulation to work correctly.
// This should be refactored to be more generic and not specific to the data link layer.
export interface QueueingProtocol extends AnyProtocol {
  getQueueLength(peer: StatefulNode): number;
}

export interface ProtocolStack {
  application: AnyProtocol;
  transport: AnyProtocol;
  network: AnyProtocol;
  dataLink: QueueingProtocol;
  physical: AnyProtocol;
}

export function linkProtocolStack(stack: ProtocolStack): ProtocolStack {
  stack.application.above = null;
  stack.application.below = stack.transport;

  stack.transport.above = stack.application;
  stack.transport.below = stack.network;

  stack.network.above = stack.transport;
  stack.network.below = stack.dataLink;

  stack.dataLink.above = stack.network;
  stack.dataLink.below = stack.physical;

  stack.physical.above = stack.dataLink;
  stack.physical.below = null;

  return stack;
}
