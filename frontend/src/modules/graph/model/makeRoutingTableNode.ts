import type {
  Node as FlowNode,
  XYPosition,
} from '@xyflow/react';
import { FLOW_NODE } from '@netsim/frontend/components/editor/canvas/node/node.constants';

export type RoutingTableFlowNode = FlowNode<{
  nodeId: number;
}, typeof FLOW_NODE.ROUTING_TABLE>;

export const getRoutingTableNodeId = (nodeId: number) => (
  `${FLOW_NODE.ROUTING_TABLE}::${nodeId}`
);

export const makeRoutingTableNode = (nodeId: number, position: XYPosition): RoutingTableFlowNode => ({
  id: getRoutingTableNodeId(nodeId),
  type: FLOW_NODE.ROUTING_TABLE,
  position,
  zIndex: 1,
  data: { nodeId },
});

export const isRoutingTableNode = (node: FlowNode): node is RoutingTableFlowNode => (
  node.type === FLOW_NODE.ROUTING_TABLE
);
