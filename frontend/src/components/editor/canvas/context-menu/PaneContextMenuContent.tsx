import { NODE_TYPE } from '@netsim/core/network/node/Node.constants';
import {
  ContextMenuContent,
  ContextMenuSub,
  ContextMenuSubTrigger,
  ContextMenuSubContent,
  ContextMenuItem,
  ContextMenuCheckboxItem,
  ContextMenuSeparator,
} from '@netsim/frontend/components/ui/ContextMenu';
import type { Vector } from '@netsim/frontend/lib/vector';
import { useCanvasStore } from '@netsim/frontend/stores/useCanvasStore';
import { useTopologyStore } from '@netsim/frontend/stores/topology/useTopologyStore';
import { useCallback } from 'react';

interface Props {
  position: Vector;
}

export const PaneContextMenuContent = ({ position }: Props) => {
  const { addNode } = useTopologyStore();
  const {
    shouldShowBuffers,
    setShowBuffers,
    shouldShowWeights,
    setShowWeights,
  } = useCanvasStore();

  const addRouter = useCallback(() => {
    addNode({
      label: 'New Router',
      type: NODE_TYPE.ROUTER,
    }, position);
  }, [addNode, position]);

  const addWorkstation = useCallback(() => {
    addNode({
      label: 'New Workstation',
      type: NODE_TYPE.WORKSTATION,
    }, position);
  }, [addNode, position]);

  return (
    <ContextMenuContent>
      <ContextMenuSub>
        <ContextMenuSubTrigger>
          New
        </ContextMenuSubTrigger>

        <ContextMenuSubContent>
          <ContextMenuItem onClick={addRouter}>
            Router
          </ContextMenuItem>

          <ContextMenuItem onClick={addWorkstation}>
            Workstation
          </ContextMenuItem>
        </ContextMenuSubContent>
      </ContextMenuSub>

      <ContextMenuSeparator />

      <ContextMenuCheckboxItem
        checked={shouldShowBuffers}
        onCheckedChange={setShowBuffers}
      >
        Show Buffers
      </ContextMenuCheckboxItem>

      <ContextMenuCheckboxItem
        checked={shouldShowWeights}
        onCheckedChange={setShowWeights}
      >
        Show Weights
      </ContextMenuCheckboxItem>
    </ContextMenuContent>
  );
};
