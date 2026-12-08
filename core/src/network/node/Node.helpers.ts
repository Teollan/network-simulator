import type { Node } from '@netsim/core/network/node/Node';
import { NODE_TYPE } from '@netsim/core/network/node/Node.constants';

export function isWorkstation(node: Node) {
  return node.type === NODE_TYPE.WORKSTATION;
}
