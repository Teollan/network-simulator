import { useEffect } from 'react';
import { Button } from '@netsim/frontend/components/ui/Button';
import {
  INTERACTION,
  useCanvasStore,
  useInteraction,
} from '@netsim/frontend/stores/useCanvasStore';
import { useTopologyStore } from '@netsim/frontend/stores/topology/useTopologyStore';

export const ConnectingHint = () => {
  const { layout } = useTopologyStore();
  const { endInteraction } = useCanvasStore();

  const interaction = useInteraction(INTERACTION.CONNECT_NODE);
  const isConnecting = interaction !== null;

  useEffect(() => {
    if (!isConnecting) {
      return;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        endInteraction();
      }
    };

    window.addEventListener('keydown', onKeyDown);

    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isConnecting, endInteraction]);

  if (!interaction || !layout) {
    return null;
  }

  const source = layout.topology.getNode(interaction.nodeId);

  return (
    <div className="absolute top-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-3 rounded-md border bg-background px-3 py-1.5 text-xs shadow-sm">
      <span>
        {`Connecting from ${source.label}. Click another node, or press Esc to cancel.`}
      </span>

      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={endInteraction}
      >
        Cancel
      </Button>
    </div>
  );
};
