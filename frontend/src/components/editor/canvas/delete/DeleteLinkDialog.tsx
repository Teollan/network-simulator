import NiceModal, { useModal } from '@ebay/nice-modal-react';
import type { Node } from '@netsim/core/network/node/Node';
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

interface DeleteLinkDialogProps {
  source: Node;
  target: Node;
  onConfirm: () => void;
}

export const DeleteLinkDialog = NiceModal.create(({
  source,
  target,
  onConfirm,
}: DeleteLinkDialogProps) => {
  const modal = useModal();

  return (
    <AlertDialog {...radixDialog(modal)}>
      <AlertDialogContent {...radixDialogContent(modal)}>
        <AlertDialogHeader>
          <AlertDialogTitle>
            Delete link?
          </AlertDialogTitle>

          <AlertDialogDescription>
            {`The link between ${source.label} and ${target.label} will be removed.`}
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
