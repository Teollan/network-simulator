import { EDGE } from '@netsim/frontend/components/editor/canvas/edge/edge.constants';
import {
  LINK_TYPE,
  type Link,
} from '@netsim/core/network/Link';
import {
  MarkerType,
  type Edge,
} from '@xyflow/react';
import type { EdgeData } from '@netsim/frontend/components/editor/canvas/edge/edge.types';
import { getBufferCapacity } from '@netsim/core/network/node/Node.helpers';
import { cn } from 'cn';
import { isLinkDisabled } from '@netsim/frontend/stores/topology/isLinkDisabled';
import type { Layout } from '@netsim/frontend/stores/topology/topology-store.typedefs';

export const linkToEdge = (link: Link, layout: Layout): Edge<EdgeData> => ({
  id: link.id.toString(),
  source: link.sourceId.toString(),
  target: link.targetId.toString(),
  type: link.type === LINK_TYPE.FULL_DUPLEX ? EDGE.FULL_DUPLEX : EDGE.HALF_DUPLEX,
  className: cn({ ['opacity-50']: isLinkDisabled(link, layout) }),
  markerEnd: { type: MarkerType.ArrowClosed },
  data: {
    link: link,
    frames: [],
    bufferSizes: {},
    bufferCapacities: {
      [link.sourceId]: getBufferCapacity(layout.topology.getNode(link.sourceId), link.targetId),
      [link.targetId]: getBufferCapacity(layout.topology.getNode(link.targetId), link.sourceId),
    },
  },
});
