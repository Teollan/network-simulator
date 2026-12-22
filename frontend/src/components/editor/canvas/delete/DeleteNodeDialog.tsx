import NiceModal, { useModal } from '@ebay/nice-modal-react';
import type { Node } from '@netsim/core/network/node/Node';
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
import {
  radixDialog,
  radixDialogContent,
} from '@netsim/frontend/lib/dialog';
import { pluralize } from '@netsim/frontend/lib/utils';

interface DeleteNodeDialogProps {
  node: Node;
  linkCount: number;
  onConfirm: () => void;
}

export const DeleteNodeDialog = NiceModal.create(({
  node,
  linkCount,
  onConfirm,
}: DeleteNodeDialogProps) => {
  const modal = useModal();

  const hasLinks = linkCount > 0;
  const hasTraffic = node.type === NODE_TYPE.WORKSTATION;
  const isTrivial = !hasLinks && !hasTraffic;

  return (
    <AlertDialog {...radixDialog(modal)}>
      <AlertDialogContent {...radixDialogContent(modal)}>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {`Delete ${node.label}?`}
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
            onClick={onConfirm}
          >
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
});
