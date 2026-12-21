import {
  useCallback,
  useEffect,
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
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { LoaderCircle } from 'lucide-react';
import { FloatingEdge } from '@netsim/frontend/components/editor/canvas/edge/FloatingEdge';
import { networkNodeToFlowNode } from '@netsim/frontend/modules/graph/model/networkNodeToFlowNode';
import { linkToEdge } from '@netsim/frontend/modules/graph/model/linkToEdge';
import { EDGE } from '@netsim/frontend/components/editor/canvas/edge/edge.constants';
import { useNetworkStore } from '@netsim/frontend/stores/useNetworkStore';
import { NODE_TYPES } from '@netsim/frontend/components/editor/canvas/node/node.constants';
import { PacketsSync } from '@netsim/frontend/components/editor/canvas/PacketsSync';
import type { FloatingEdgeData } from '@netsim/frontend/components/editor/canvas/edge/edge.types';

const EDGE_TYPES = {
  [EDGE.DEFAULT]: FloatingEdge,
};

const CanvasFlow = () => {
  const { networkLayout, isGenerating } = useNetworkStore();
  const { fitView } = useReactFlow();

  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge<FloatingEdgeData>>([]);

  const onConnect = useCallback((connection: Connection) => (
    setEdges((edge) => addEdge(connection, edge))
  ), [setEdges]);

  useEffect(() => {
    if (!networkLayout) {
      return;
    }

    const { network, positions } = networkLayout;

    setNodes(network.getNodes().map((node) => {
      const position = positions.get(node.id) ?? {
        x: 0,
        y: 0,
      };

      return networkNodeToFlowNode(node, position);
    }));

    setEdges(network.getLinks().map(linkToEdge));

    fitView();
  }, [networkLayout, setNodes, setEdges, fitView]);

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

      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={NODE_TYPES}
        edgeTypes={EDGE_TYPES}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        colorMode="system"
        fitView
      >
        <Background />

        <PacketsSync setEdges={setEdges} />

        <Controls />
      </ReactFlow>
    </div>
  );
};

export const Canvas = () => (
  <ReactFlowProvider>
    <CanvasFlow />
  </ReactFlowProvider>
);
