import { DeleteNodeDialog } from '@netsim/frontend/components/editor/canvas/delete/DeleteNodeDialog';
import { EditNodeDialog } from '@netsim/frontend/components/editor/canvas/edit/EditNodeDialog';
import { NODE_SIZE } from '@netsim/frontend/components/editor/canvas/node/node.constants';
import {
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
} from '@netsim/frontend/components/ui/ContextMenu';
import { showDialog } from '@netsim/frontend/lib/dialog';
import {
  getRoutingTableNodeId,
  makeRoutingTableNode,
} from '@netsim/frontend/modules/graph/model/makeRoutingTableNode';
import {
  INTERACTION,
  useCanvasStore,
} from '@netsim/frontend/stores/useCanvasStore';
import { useTopologyStore } from '@netsim/frontend/stores/topology/useTopologyStore';
import { useReactFlow } from '@xyflow/react';
import { useCallback } from 'react';

const ROUTING_TABLE_GAP = 16; // px

interface Props {
  nodeId: number;
}

export const NodeContextMenuContent = ({ nodeId }: Props) => {
  const {
    layout,
    editNode,
    deleteNode,
    setNodeEnable,
  } = useTopologyStore();

  const { startInteraction } = useCanvasStore();

  const {
    getNode,
    addNodes,
    updateNode,
  } = useReactFlow();

  const edit = useCallback(() => {
    if (!layout) {
      return;
    }

    showDialog(EditNodeDialog, {
      node: layout.topology.getNode(nodeId),
      onSubmit: editNode,
    });
  }, [layout, nodeId, editNode]);

  const connect = useCallback(() => {
    startInteraction({
      kind: INTERACTION.CONNECT_NODE,
      nodeId,
    });
  }, [startInteraction, nodeId]);

  const showRoutingTable = useCallback(() => {
    const node = getNode(nodeId.toString());

    if (!node) {
      return;
    }

    const position = {
      x: node.position.x + NODE_SIZE + ROUTING_TABLE_GAP,
      y: node.position.y,
    };

    const tableId = getRoutingTableNodeId(nodeId);

    if (getNode(tableId)) {
      updateNode(tableId, { position });
    } else {
      addNodes(makeRoutingTableNode(nodeId, position));
    }
  }, [nodeId, getNode, addNodes, updateNode]);

  const isDisabled = layout?.disabledNodes.has(nodeId) ?? false;

  const toggleEnabled = useCallback(() => {
    setNodeEnable(nodeId, isDisabled);
  }, [setNodeEnable, nodeId, isDisabled]);

  const remove = useCallback(() => {
    if (!layout) {
      return;
    }

    const { topology } = layout;

    showDialog(DeleteNodeDialog, {
      node: topology.getNode(nodeId),
      linkCount: topology.findLinksWith(nodeId).length,
      onConfirm: () => deleteNode(nodeId),
    });
  }, [layout, nodeId, deleteNode]);

  return (
    <ContextMenuContent>
      <ContextMenuItem onClick={edit}>
        Edit
      </ContextMenuItem>

      <ContextMenuItem onClick={connect}>
        Connect
      </ContextMenuItem>

      <ContextMenuItem onClick={showRoutingTable}>
        Show Routing Table
      </ContextMenuItem>

      <ContextMenuItem onClick={toggleEnabled}>
        {isDisabled ? 'Enable' : 'Disable'}
      </ContextMenuItem>

      <ContextMenuSeparator />

      <ContextMenuItem
        variant="destructive"
        onClick={remove}
      >
        Delete
      </ContextMenuItem>
    </ContextMenuContent>
  );
};
