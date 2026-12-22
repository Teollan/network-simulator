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
  linkId: number;
}

export const EdgeContextMenuContent = ({ linkId }: Props) => {
  const {
    startInteraction,
  } = useCanvasStore();

  const edit = useCallback(() => (
    startInteraction({
      kind: INTERACTION.EDIT_LINK,
      linkId,
    })
  ), [linkId, startInteraction]);

  const remove = useCallback(() => (
    startInteraction({
      kind: INTERACTION.DELETE_LINK,
      linkId,
    })
  ), [linkId, startInteraction]);

  return (
    <ContextMenuContent>
      <ContextMenuItem onClick={edit}>
        Edit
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
