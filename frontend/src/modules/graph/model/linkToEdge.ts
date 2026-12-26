import { EDGE } from '@netsim/frontend/components/editor/canvas/edge/edge.constants';
import {
  LINK_TYPE,
  type Link,
} from '@netsim/core/network/Link';
import type { Topology } from '@netsim/core/network/Topology';
import {
  MarkerType,
  type Edge,
} from '@xyflow/react';
import type { EdgeData } from '@netsim/frontend/components/editor/canvas/edge/edge.types';
import { getBufferCapacity } from '@netsim/core/network/node/Node.helpers';

export const linkToEdge = (link: Link, topology: Topology): Edge<EdgeData> => ({
  id: link.id.toString(),
  source: link.sourceId.toString(),
  target: link.targetId.toString(),
  type: link.type === LINK_TYPE.FULL_DUPLEX ? EDGE.FULL_DUPLEX : EDGE.HALF_DUPLEX,
  markerEnd: {
    type: MarkerType.ArrowClosed,
  },
  data: {
    link: link,
    frames: [],
    bufferSizes: {},
    bufferCapacities: {
      [link.sourceId]: getBufferCapacity(topology.getNode(link.sourceId), link.targetId),
      [link.targetId]: getBufferCapacity(topology.getNode(link.targetId), link.sourceId),
    },
  },
});
