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

export const EditNodeDialog = () => {
  const { layout, editNode } = useTopologyStore();
  const { endInteraction } = useCanvasStore();

  const interaction = useInteraction(INTERACTION.EDIT_NODE);

  const node = useRetained(useMemo(() => {
    if (!layout || !interaction) {
      return null;
    }

    return layout.topology.getNode(interaction.nodeId);
  }, [layout, interaction]));

  const submit = useCallback((fields: UpdateNodeFields) => {
    editNode(fields);

    endInteraction();
  }, [endInteraction, editNode]);

  return (
    <Dialog
      open={Boolean(interaction)}
      onOpenChange={endInteraction}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            Edit node
          </DialogTitle>

          <DialogDescription>
            {node?.label}
          </DialogDescription>
        </DialogHeader>

        {node && (
          <NodeEditForm
            key={node.id}
            node={node}
            onSubmit={submit}
          />
        )}
      </DialogContent>
    </Dialog>
  );
};
