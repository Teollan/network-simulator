import type { UpdateLinkFields } from '@netsim/core/network/Link';
import { LinkEditForm } from '@netsim/frontend/components/editor/canvas/edit/LinkEditForm';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@netsim/frontend/components/ui/Dialog';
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

export const EditLinkDialog = () => {
  const { layout, editLink } = useTopologyStore();
  const { endInteraction } = useCanvasStore();

  const interaction = useInteraction(INTERACTION.EDIT_LINK);

  const details = useRetained(useMemo(() => {
    if (!layout || !interaction) {
      return null;
    }

    const link = layout.topology.getLink(interaction.linkId);
    const source = layout.topology.getNode(link.sourceId);
    const target = layout.topology.getNode(link.targetId);

    return {
      link,
      labels: {
        source: source.label,
        target: target.label,
      },
    };
  }, [layout, interaction]));

  const link = details?.link ?? null;
  const labels = details?.labels ?? null;

  const submit = useCallback((fields: UpdateLinkFields) => {
    editLink(fields);

    endInteraction();
  }, [endInteraction, editLink]);

  return (
    <Dialog
      open={Boolean(interaction)}
      onOpenChange={endInteraction}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            Edit link
          </DialogTitle>

          <DialogDescription>
            {labels && `${labels.source} – ${labels.target}`}
          </DialogDescription>
        </DialogHeader>

        {link && (
          <LinkEditForm
            key={link.id}
            link={link}
            onSubmit={submit}
          />
        )}
      </DialogContent>
    </Dialog>
  );
};
