import type {
  Node as FlowNode,
  XYPosition,
} from '@xyflow/react';
import { FLOW_NODE } from '@netsim/frontend/components/editor/canvas/node/node.constants';
import type { Node } from '@netsim/core/network/node/Node';
import { NODE_TYPE } from '@netsim/core/network/node/Node.constants';

const NODE_TYPE_MAP = {
  [NODE_TYPE.ROUTER]: FLOW_NODE.ROUTER,
  [NODE_TYPE.WORKSTATION]: FLOW_NODE.WORKSTATION,
};

export const networkNodeToFlowNode = (node: Node, position: XYPosition): FlowNode => ({
  id: node.id.toString(),
  type: NODE_TYPE_MAP[node.type],
  position,
  data: { label: node.label },
});
