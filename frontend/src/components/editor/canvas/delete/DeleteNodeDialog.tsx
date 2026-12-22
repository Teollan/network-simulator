import { NODE_TYPE } from '@netsim/core/network/node/Node.constants';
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
import { pluralize } from '@netsim/frontend/lib/utils';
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

export const DeleteNodeDialog = () => {
  const { layout, deleteNode } = useTopologyStore();
  const { endInteraction } = useCanvasStore();

  const interaction = useInteraction(INTERACTION.DELETE_NODE);

  const details = useRetained(useMemo(() => {
    if (!layout || !interaction) {
      return null;
    }

    const node = layout.topology.getNode(interaction.nodeId);
    const linkCount = layout.topology.findLinksWith(node.id).length;

    return {
      node,
      linkCount,
    };
  }, [layout, interaction]));

  const node = details?.node ?? null;
  const linkCount = details?.linkCount ?? 0;

  const confirm = useCallback(() => {
    if (interaction) {
      deleteNode(interaction.nodeId);
    }

    endInteraction();
  }, [endInteraction, deleteNode, interaction]);

  const hasLinks = linkCount > 0;
  const hasTraffic = node?.type === NODE_TYPE.WORKSTATION;
  const isTrivial = !hasLinks && !hasTraffic;

  return (
    <AlertDialog
      open={Boolean(interaction)}
      onOpenChange={endInteraction}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {`Delete ${node?.label}?`}
          </AlertDialogTitle>

          <AlertDialogDescription>
            {hasLinks &&
              `Its ${pluralize(linkCount, 'link')} will be removed. `
            }

            {hasTraffic &&
              'Its traffic generators will be removed.'
            }

            {isTrivial &&
              'The node will be removed.'
            }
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
