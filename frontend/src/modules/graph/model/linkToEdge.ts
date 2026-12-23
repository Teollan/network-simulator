import { EDGE } from '@netsim/frontend/components/editor/canvas/edge/edge.constants';
import {
  LINK_TYPE,
  type Link,
} from '@netsim/core/network/Link';
import type { Edge } from '@xyflow/react';
import type { EdgeData } from '@netsim/frontend/components/editor/canvas/edge/edge.types';

export const linkToEdge = (link: Link): Edge<EdgeData> => ({
  id: link.id.toString(),
  source: link.sourceId.toString(),
  target: link.targetId.toString(),
  type: link.type === LINK_TYPE.FULL_DUPLEX ? EDGE.FULL_DUPLEX : EDGE.HALF_DUPLEX,
  data: {
    link: link,
    frames: [],
  },
});
