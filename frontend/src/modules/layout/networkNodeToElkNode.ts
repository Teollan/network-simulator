import type { ElkNode } from 'elkjs';
import type { Node } from '@netsim/core/network/node/Node';
import { NODE_SIZE } from '@netsim/frontend/components/editor/canvas/node/node.constants';

export const networkNodeToElkNode = (node: Node): ElkNode => ({
  id: node.id.toString(),
  width: NODE_SIZE,
  height: NODE_SIZE,
});
