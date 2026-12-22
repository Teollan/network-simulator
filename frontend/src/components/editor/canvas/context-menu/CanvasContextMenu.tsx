import { PaneContextMenuContent } from '@netsim/frontend/components/editor/canvas/context-menu/PaneContextMenuContent';
import { NodeContextMenuContent } from '@netsim/frontend/components/editor/canvas/context-menu/NodeContextMenuContent';
import { EdgeContextMenuContent } from '@netsim/frontend/components/editor/canvas/context-menu/EdgeContextMenuContent';
import {
  ContextMenu,
  ContextMenuTrigger,
} from '@netsim/frontend/components/ui/ContextMenu';
import { useCanvasStore } from '@netsim/frontend/stores/useCanvasStore';
import {
  useMemo,
  type PropsWithChildren,
} from 'react';

export const CanvasContextMenu = ({ children }: PropsWithChildren) => {
  const { target } = useCanvasStore();

  const Content = useMemo(() => {
    if (!target) {
      return null;
    }

    switch (target.kind) {
      case 'pane':
        return <PaneContextMenuContent position={target.position} />;
      case 'node':
        return <NodeContextMenuContent nodeId={target.nodeId} />;
      case 'link':
        return <EdgeContextMenuContent linkId={target.linkId} />;
    }
  }, [target]);

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div className="size-full">
          {children}
        </div>
      </ContextMenuTrigger>

      {Content}
    </ContextMenu>
  );
};
