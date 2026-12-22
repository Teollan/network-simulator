import { NODE_TYPE } from '@netsim/core/network/node/Node.constants';
import {
  ContextMenuContent,
  ContextMenuSub,
  ContextMenuSubTrigger,
  ContextMenuSubContent,
  ContextMenuItem,
} from '@netsim/frontend/components/ui/ContextMenu';
import type { Vector } from '@netsim/frontend/lib/vector';
import { useTopologyStore } from '@netsim/frontend/stores/useTopologyStore';
import { useCallback } from 'react';

interface Props {
  position: Vector;
}

export const PaneContextMenuContent = ({ position }: Props) => {
  const { addNode } = useTopologyStore();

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
    </ContextMenuContent>
  );
};
