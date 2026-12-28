import {
  useCallback,
  useEffect,
  useRef,
  type MouseEvent,
} from 'react';
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  Controls,
  addEdge,
  useNodesState,
  useEdgesState,
  useReactFlow,
  type Node,
  type Edge,
  type Connection,
  type OnNodeDrag,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { LoaderCircle } from 'lucide-react';
import { toast } from 'sonner';
import type { Topology } from '@netsim/core/network/Topology';
import { networkNodeToFlowNode } from '@netsim/frontend/modules/graph/model/networkNodeToFlowNode';
import { linkToEdge } from '@netsim/frontend/modules/graph/model/linkToEdge';
import { isRoutingTableNode } from '@netsim/frontend/modules/graph/model/makeRoutingTableNode';
import { EDGE } from '@netsim/frontend/components/editor/canvas/edge/edge.constants';
import { useTopologyStore } from '@netsim/frontend/stores/topology/useTopologyStore';
import { PacketsSync } from '@netsim/frontend/components/editor/canvas/PacketsSync';
import type { EdgeData } from '@netsim/frontend/components/editor/canvas/edge/edge.types';
import {
  INTERACTION,
  useCanvasStore,
  useInteraction,
} from '@netsim/frontend/stores/useCanvasStore';
import { CanvasContextMenu } from '@netsim/frontend/components/editor/canvas/context-menu/CanvasContextMenu';
import { ConnectingHint } from '@netsim/frontend/components/editor/canvas/ConnectingHint';
import { HalfDuplexEdge } from '@netsim/frontend/components/editor/canvas/edge/HalfDuplexEdge';
import { FullDuplexEdge } from '@netsim/frontend/components/editor/canvas/edge/FullDuplexEdge';
import { FLOW_NODE } from '@netsim/frontend/components/editor/canvas/node/node.constants';
import { RouterNode } from '@netsim/frontend/components/editor/canvas/node/RouterNode';
import { WorkstationNode } from '@netsim/frontend/components/editor/canvas/node/WorkstationNode';
import { RoutingTableNode } from '@netsim/frontend/components/editor/canvas/node/RoutingTableNode';

const EDGE_TYPES = {
  [EDGE.HALF_DUPLEX]: HalfDuplexEdge,
  [EDGE.FULL_DUPLEX]: FullDuplexEdge,
};

const NODE_TYPES = {
  [FLOW_NODE.ROUTER]: RouterNode,
  [FLOW_NODE.WORKSTATION]: WorkstationNode,
  [FLOW_NODE.ROUTING_TABLE]: RoutingTableNode,
};

const CanvasFlow = () => {
  const {
    layout,
    generateTopology,
    isGenerating,
    addLink,
  } = useTopologyStore();

  const {
    setTarget,
    resetTarget,
    endInteraction,
  } = useCanvasStore();

  const connecting = useInteraction(INTERACTION.CONNECT_NODE);

  const { fitView, screenToFlowPosition } = useReactFlow();

  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge<EdgeData>>([]);

  const onConnect = useCallback((connection: Connection) => (
    setEdges((edge) => addEdge(connection, edge))
  ), [setEdges]);

  const onNodeClick = useCallback((_: MouseEvent, node: Node) => {
    if (!connecting || !layout || isRoutingTableNode(node)) {
      return;
    }

    const sourceId = connecting.nodeId;
    const targetId = Number(node.id);

    endInteraction();

    if (targetId === sourceId) {
      return;
    }

    if (layout.topology.findLinkBetween(sourceId, targetId)) {
      toast.error('These nodes are already linked');

      return;
    }

    addLink({
      sourceId,
      targetId,
    });
  }, [connecting, layout, endInteraction, addLink]);

  const cancelConnecting = useCallback(() => {
    if (connecting) {
      endInteraction();
    }
  }, [connecting, endInteraction]);

  const onPaneClick = useCallback(() => {
    resetTarget();
    cancelConnecting();
  }, [resetTarget, cancelConnecting]);

  const onNodeDragStop: OnNodeDrag = useCallback((_, node) => {
    if (isRoutingTableNode(node)) {
      return;
    }

    // TODO: change this to a store action instead of mutating the layout directly`
    layout?.positions.set(Number(node.id), node.position);
  }, [layout]);

  const openPaneContextMenu = useCallback((event: MouseEvent | globalThis.MouseEvent) => {
    cancelConnecting();

    setTarget({
      kind: 'pane',
      position: screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      }),
    });
  }, [cancelConnecting, screenToFlowPosition, setTarget]);

  const openNodeContextMenu = useCallback((_: MouseEvent, node: Node) => {
    cancelConnecting();

    setTarget({
      kind: 'node',
      nodeId: Number(node.id),
    });
  }, [cancelConnecting, setTarget]);

  const openEdgeContextMenu = useCallback((_: MouseEvent, edge: Edge) => {
    cancelConnecting();

    setTarget({
      kind: 'link',
      linkId: Number(edge.id),
    });
  }, [cancelConnecting, setTarget]);

  const fittedTopology = useRef<Topology | null>(null);

  useEffect(() => {
    if (!layout) {
      return;
    }

    const { topology } = layout;

    const isNewTopology = fittedTopology.current !== topology;

    const networkNodes = topology.getNodes().map((node) => networkNodeToFlowNode(node, layout));

    setNodes((nodes) => [
      ...networkNodes,
      ...nodes.filter((node) => (
        !isNewTopology
        && isRoutingTableNode(node)
        && networkNodes.some(({ id }) => id === node.data.nodeId.toString())
      )),
    ]);

    setEdges(topology.getLinks().map((link) => linkToEdge(link, layout)));

    if (isNewTopology) {
      fittedTopology.current = topology;

      fitView();
    }
  }, [layout, setNodes, setEdges, fitView]);

  useEffect(() => {
    if (!layout) {
      generateTopology();
    }
  }, [layout, generateTopology]);

  return (
    <div className="relative size-full">
      {isGenerating && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-background/60">
          <LoaderCircle
            className="size-6 animate-spin text-muted-foreground"
            aria-label="Generating network"
          />
        </div>
      )}

      <ConnectingHint />

      <CanvasContextMenu>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={NODE_TYPES}
          edgeTypes={EDGE_TYPES}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onPaneClick={onPaneClick}
          onNodeClick={onNodeClick}
          onNodeDragStop={onNodeDragStop}
          onPaneContextMenu={openPaneContextMenu}
          onNodeContextMenu={openNodeContextMenu}
          onEdgeContextMenu={openEdgeContextMenu}
          onConnect={onConnect}
          colorMode="system"
          fitView
        >
          <Background />

          <PacketsSync setEdges={setEdges} />

          <Controls />
        </ReactFlow >
      </CanvasContextMenu>
    </div >
  );
};

export const Canvas = () => (
  <ReactFlowProvider>
    <CanvasFlow />
  </ReactFlowProvider>
);
