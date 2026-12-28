import { DeleteLinkDialog } from '@netsim/frontend/components/editor/canvas/delete/DeleteLinkDialog';
import { EditLinkDialog } from '@netsim/frontend/components/editor/canvas/edit/EditLinkDialog';
import {
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
} from '@netsim/frontend/components/ui/ContextMenu';
import { showDialog } from '@netsim/frontend/lib/dialog';
import { useTopologyStore } from '@netsim/frontend/stores/topology/useTopologyStore';
import { useCallback } from 'react';

interface Props {
  linkId: number;
}

export const EdgeContextMenuContent = ({ linkId }: Props) => {
  const {
    layout,
    editLink,
    deleteLink,
    setLinkEnable,
  } = useTopologyStore();

  const resolveLink = useCallback(() => {
    if (!layout) {
      return null;
    }

    const { topology } = layout;
    const link = topology.getLink(linkId);

    return {
      link,
      source: topology.getNode(link.sourceId),
      target: topology.getNode(link.targetId),
    };
  }, [layout, linkId]);

  const edit = useCallback(() => {
    const resolved = resolveLink();

    if (!resolved) {
      return;
    }

    showDialog(EditLinkDialog, {
      ...resolved,
      onSubmit: editLink,
    });
  }, [resolveLink, editLink]);

  const isDisabled = layout?.disabledLinks.has(linkId) ?? false;

  const toggleEnabled = useCallback(() => {
    setLinkEnable(linkId, isDisabled);
  }, [setLinkEnable, linkId, isDisabled]);

  const remove = useCallback(() => {
    const resolved = resolveLink();

    if (!resolved) {
      return;
    }

    showDialog(DeleteLinkDialog, {
      source: resolved.source,
      target: resolved.target,
      onConfirm: () => deleteLink(linkId),
    });
  }, [resolveLink, linkId, deleteLink]);

  return (
    <ContextMenuContent>
      <ContextMenuItem onClick={edit}>
        Edit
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
