import { EDGE } from '@netsim/frontend/components/editor/canvas/edge/edge.constants';
import type { Link } from '@netsim/core/network/Link';
import type { Edge } from '@xyflow/react';
import type { FloatingEdgeData } from '@netsim/frontend/components/editor/canvas/edge/edge.types';

export const linkToEdge = (link: Link): Edge<FloatingEdgeData> => ({
  id: link.id.toString(),
  source: link.sourceId.toString(),
  target: link.targetId.toString(),
  type: EDGE.DEFAULT,
  data: {
    model: link,
    packets: [],
  },
});
