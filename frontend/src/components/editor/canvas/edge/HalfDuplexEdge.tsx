import {
  useInternalNode,
  type Edge,
  type EdgeProps,
} from '@xyflow/react';
import type { EdgeData } from '@netsim/frontend/components/editor/canvas/edge/edge.types';
import {
  LINK_MEDIUM,
} from '@netsim/core/network/Link';
import { getOutlineSegment } from '@netsim/frontend/components/editor/canvas/edge/getOutlineSegment';
import { Line } from '@netsim/frontend/components/editor/canvas/edge/Line';

export function HalfDuplexEdge({
  id,
  source,
  target,
  markerEnd,
  style,
  data,
}: EdgeProps<Edge<EdgeData>>) {
  const sourceNode = useInternalNode(source);
  const targetNode = useInternalNode(target);

  if (!sourceNode || !targetNode) {
    return null;
  }

  const segment = getOutlineSegment(sourceNode, targetNode);

  if (!segment) {
    return null;
  }

  const isDashed = data?.link.medium === LINK_MEDIUM.SATELLITE;
  const framesFromSource = data?.frames.filter((frame) => frame.sourceId === sourceNode.id.toString()) || [];
  const framesFromTarget = data?.frames.filter((frame) => frame.sourceId !== sourceNode.id.toString()) || [];

  return (
    <Line
      id={id}
      weight={data?.link.weight}
      start={segment.start}
      end={segment.end}
      isDashed={isDashed}
      startToEndBufferSize={data?.bufferSizes[source] ?? 0}
      startToEndBufferCapacity={data?.bufferCapacities[source]}
      startToEndFrames={framesFromSource}
      endToStartBufferSize={data?.bufferSizes[target] ?? 0}
      endToStartBufferCapacity={data?.bufferCapacities[target]}
      endToStartFrames={framesFromTarget}
      markerStart={markerEnd}
      markerEnd={markerEnd}
      style={style}
    />
  );
}
