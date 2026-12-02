import type { Node } from '@km/core/network/node/Node';
import { NODE_TYPE } from '@km/core/network/node/Node.constants';

export function isWorkstation(node: Node) {
  return node.type === NODE_TYPE.WORKSTATION;
}
