import NiceModal, {
  type NiceModalHandler,
  type NiceModalHocProps,
} from '@ebay/nice-modal-react';
import type { FC } from 'react';

export type DialogProps<P extends NiceModalHocProps> = Omit<P, keyof NiceModalHocProps>;

export const showDialog = <P extends NiceModalHocProps>(dialog: FC<P>, props: DialogProps<P>) => {
  void NiceModal.show(dialog, props as Partial<P>);
};

export const radixDialog = (modal: NiceModalHandler) => ({
  open: modal.visible,
  onOpenChange: (open: boolean) => {
    if (!open) {
      void modal.hide();
    }
  },
});

export const radixDialogContent = (modal: NiceModalHandler) => ({
  onCloseAutoFocus: () => modal.remove(),
});
