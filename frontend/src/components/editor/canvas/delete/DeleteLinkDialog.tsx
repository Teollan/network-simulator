import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@netsim/frontend/components/ui/AlertDialog';
import {
  INTERACTION,
  useCanvasStore,
  useInteraction,
} from '@netsim/frontend/stores/useCanvasStore';
import { useTopologyStore } from '@netsim/frontend/stores/useTopologyStore';
import { useRetained } from '@netsim/frontend/hooks/useRetained';
import {
  useCallback,
  useMemo,
} from 'react';

export const DeleteLinkDialog = () => {
  const { layout, deleteLink } = useTopologyStore();
  const { endInteraction } = useCanvasStore();

  const interaction = useInteraction(INTERACTION.DELETE_LINK);

  const labels = useRetained(useMemo(() => {
    if (!layout || !interaction) {
      return null;
    }

    const link = layout.topology.getLink(interaction.linkId);
    const source = layout.topology.getNode(link.sourceId);
    const target = layout.topology.getNode(link.targetId);

    return {
      source: source.label,
      target: target.label,
    };
  }, [layout, interaction]));

  const confirm = useCallback(() => {
    if (interaction) {
      deleteLink(interaction.linkId);
    }

    endInteraction();
  }, [endInteraction, deleteLink, interaction]);

  return (
    <AlertDialog
      open={Boolean(interaction)}
      onOpenChange={endInteraction}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            Delete link?
          </AlertDialogTitle>

          <AlertDialogDescription>
            {`The link between ${labels?.source} and ${labels?.target} will be removed.`}
          </AlertDialogDescription>
        </AlertDialogHeader>

        <AlertDialogFooter>
          <AlertDialogCancel>
            Cancel
          </AlertDialogCancel>

          <AlertDialogAction
            variant="destructive"
            onClick={confirm}
          >
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
