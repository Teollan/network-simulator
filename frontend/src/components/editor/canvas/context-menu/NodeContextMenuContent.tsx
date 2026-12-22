import { DeleteNodeDialog } from '@netsim/frontend/components/editor/canvas/delete/DeleteNodeDialog';
import { EditNodeDialog } from '@netsim/frontend/components/editor/canvas/edit/EditNodeDialog';
import {
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
} from '@netsim/frontend/components/ui/ContextMenu';
import { showDialog } from '@netsim/frontend/lib/dialog';
import {
  INTERACTION,
  useCanvasStore,
} from '@netsim/frontend/stores/useCanvasStore';
import { useTopologyStore } from '@netsim/frontend/stores/useTopologyStore';
import { useCallback } from 'react';

interface Props {
  nodeId: number;
}

export const NodeContextMenuContent = ({ nodeId }: Props) => {
  const {
    layout,
    editNode,
    deleteNode,
  } = useTopologyStore();
  const { startInteraction } = useCanvasStore();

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
