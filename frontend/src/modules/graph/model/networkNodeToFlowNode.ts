import type { Node as FlowNode } from '@xyflow/react';
import { FLOW_NODE } from '@netsim/frontend/components/editor/canvas/node/node.constants';
import type { Node } from '@netsim/core/network/node/Node';
import { NODE_TYPE } from '@netsim/core/network/node/Node.constants';
import { cn } from '@netsim/frontend/lib/utils';
import type { Layout } from '@netsim/frontend/stores/topology/topology-store.typedefs';
import { zero } from '@netsim/frontend/lib/vector';

const NODE_TYPE_MAP = {
  [NODE_TYPE.ROUTER]: FLOW_NODE.ROUTER,
  [NODE_TYPE.WORKSTATION]: FLOW_NODE.WORKSTATION,
};

export const networkNodeToFlowNode = (node: Node, { positions, disabledNodes }: Layout): FlowNode => ({
  id: node.id.toString(),
  type: NODE_TYPE_MAP[node.type],
  position: positions.get(node.id) ?? zero(),
  className: cn({ ['opacity-50']: disabledNodes.has(node.id) }),
  data: { label: node.label },
});
