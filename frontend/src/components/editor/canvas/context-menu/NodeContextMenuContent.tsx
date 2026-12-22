import {
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
} from '@netsim/frontend/components/ui/ContextMenu';
import {
  INTERACTION,
  useCanvasStore,
} from '@netsim/frontend/stores/useCanvasStore';
import { useCallback } from 'react';

interface Props {
  nodeId: number;
}

export const NodeContextMenuContent = ({ nodeId }: Props) => {
  const {
    startInteraction,
  } = useCanvasStore();

  const edit = useCallback(() => {
    startInteraction({
      kind: INTERACTION.EDIT_NODE,
      nodeId,
    });
  }, [startInteraction, nodeId]);

  const connect = useCallback(() => {
    startInteraction({
      kind: INTERACTION.CONNECT_NODE,
      nodeId,
    });
  }, [startInteraction, nodeId]);

  const remove = useCallback(() => {
    startInteraction({
      kind: INTERACTION.DELETE_NODE,
      nodeId,
    });
  }, [startInteraction, nodeId]);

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
