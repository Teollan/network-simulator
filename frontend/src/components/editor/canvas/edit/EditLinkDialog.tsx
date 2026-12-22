import NiceModal, { useModal } from '@ebay/nice-modal-react';
import type {
  Link,
  UpdateLinkFields,
} from '@netsim/core/network/Link';
import type { Node } from '@netsim/core/network/node/Node';
import { LinkEditForm } from '@netsim/frontend/components/editor/canvas/edit/LinkEditForm';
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

interface EditLinkDialogProps {
  link: Link;
  source: Node;
  target: Node;
  onSubmit: (fields: UpdateLinkFields) => void;
}

export const EditLinkDialog = NiceModal.create(({
  link,
  source,
  target,
  onSubmit,
}: EditLinkDialogProps) => {
  const modal = useModal();

  const submit = (fields: UpdateLinkFields) => {
    onSubmit(fields);

    void modal.hide();
  };

  return (
    <Dialog {...radixDialog(modal)}>
      <DialogContent {...radixDialogContent(modal)}>
        <DialogHeader>
          <DialogTitle>
            Edit link
          </DialogTitle>

          <DialogDescription>
            {`${source.label} – ${target.label}`}
          </DialogDescription>
        </DialogHeader>

        <LinkEditForm
          link={link}
          onSubmit={submit}
        />
      </DialogContent>
    </Dialog>
  );
});
