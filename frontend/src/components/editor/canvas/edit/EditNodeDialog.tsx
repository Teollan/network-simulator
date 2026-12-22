import NiceModal, { useModal } from '@ebay/nice-modal-react';
import type { Node } from '@netsim/core/network/node/Node';
import type { UpdateNodeFields } from '@netsim/core/network/node/Node.typedefs';
import { NodeEditForm } from '@netsim/frontend/components/editor/canvas/edit/NodeEditForm';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@netsim/frontend/components/ui/Dialog';
import {
  radixDialog,
  radixDialogContent,
} from '@netsim/frontend/lib/dialog';

interface EditNodeDialogProps {
  node: Node;
  onSubmit: (fields: UpdateNodeFields) => void;
}

export const EditNodeDialog = NiceModal.create(({
  node,
  onSubmit,
}: EditNodeDialogProps) => {
  const modal = useModal();

  const submit = (fields: UpdateNodeFields) => {
    onSubmit(fields);

    void modal.hide();
  };

  return (
    <Dialog {...radixDialog(modal)}>
      <DialogContent {...radixDialogContent(modal)}>
        <DialogHeader>
          <DialogTitle>
            Edit node
          </DialogTitle>

          <DialogDescription>
            {node.label}
          </DialogDescription>
        </DialogHeader>

        <NodeEditForm
          node={node}
          onSubmit={submit}
        />
      </DialogContent>
    </Dialog>
  );
});
