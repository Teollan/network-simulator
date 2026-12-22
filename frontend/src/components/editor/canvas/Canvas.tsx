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
import { FloatingEdge } from '@netsim/frontend/components/editor/canvas/edge/FloatingEdge';
import { networkNodeToFlowNode } from '@netsim/frontend/modules/graph/model/networkNodeToFlowNode';
import { linkToEdge } from '@netsim/frontend/modules/graph/model/linkToEdge';
import { EDGE } from '@netsim/frontend/components/editor/canvas/edge/edge.constants';
import { useTopologyStore } from '@netsim/frontend/stores/useTopologyStore';
import { NODE_TYPES } from '@netsim/frontend/components/editor/canvas/node/node.constants';
import { PacketsSync } from '@netsim/frontend/components/editor/canvas/PacketsSync';
import type { FloatingEdgeData } from '@netsim/frontend/components/editor/canvas/edge/edge.types';
import {
  INTERACTION,
  useCanvasStore,
  useInteraction,
} from '@netsim/frontend/stores/useCanvasStore';
import { CanvasContextMenu } from '@netsim/frontend/components/editor/canvas/context-menu/CanvasContextMenu';
import { ConnectingHint } from '@netsim/frontend/components/editor/canvas/ConnectingHint';
import { EditNodeDialog } from '@netsim/frontend/components/editor/canvas/edit/EditNodeDialog';
import { EditLinkDialog } from '@netsim/frontend/components/editor/canvas/edit/EditLinkDialog';
import { DeleteLinkDialog } from '@netsim/frontend/components/editor/canvas/delete/DeleteLinkDialog';
import { DeleteNodeDialog } from '@netsim/frontend/components/editor/canvas/delete/DeleteNodeDialog';

const EDGE_TYPES = {
  [EDGE.DEFAULT]: FloatingEdge,
};

const CanvasFlow = () => {
  const {
    layout,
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
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge<FloatingEdgeData>>([]);

  const onConnect = useCallback((connection: Connection) => (
    setEdges((edge) => addEdge(connection, edge))
  ), [setEdges]);

  const onNodeClick = useCallback((_: MouseEvent, node: Node) => {
    if (!connecting || !layout) {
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

  const onPaneClick = useCallback(() => {
    resetTarget();

    if (connecting) {
      endInteraction();
    }
  }, [connecting, resetTarget, endInteraction]);

  const onNodeDragStop: OnNodeDrag = useCallback((_, node) => {
    // TODO: change this to a store action instead of mutating the layout directly`
    layout?.positions.set(Number(node.id), node.position);
  }, [layout]);

  const openPaneContextMenu = useCallback((event: MouseEvent | globalThis.MouseEvent) => (
    setTarget({
      kind: 'pane',
      position: screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      }),
    })
  ), [screenToFlowPosition, setTarget]);

  const openNodeContextMenu = useCallback((_: MouseEvent, node: Node) => (
    setTarget({
      kind: 'node',
      nodeId: Number(node.id),
    })
  ), [setTarget]);

  const openEdgeContextMenu = useCallback((_: MouseEvent, edge: Edge) => (
    setTarget({
      kind: 'link',
      linkId: Number(edge.id),
    })
  ), [setTarget]);

  const fittedTopology = useRef<Topology | null>(null);

  useEffect(() => {
    if (!layout) {
      return;
    }

    const { topology, positions } = layout;

    setNodes(topology.getNodes().map((node) => {
      const position = positions.get(node.id) ?? {
        x: 0,
        y: 0,
      };

      return networkNodeToFlowNode(node, position);
    }));

    setEdges(topology.getLinks().map(linkToEdge));

    if (fittedTopology.current !== topology) {
      fittedTopology.current = topology;

      fitView();
    }
  }, [layout, setNodes, setEdges, fitView]);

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

      <EditNodeDialog />

      <EditLinkDialog />

      <DeleteNodeDialog />

      <DeleteLinkDialog />
    </div >
  );
};

export const Canvas = () => (
  <ReactFlowProvider>
    <CanvasFlow />
  </ReactFlowProvider>
);
