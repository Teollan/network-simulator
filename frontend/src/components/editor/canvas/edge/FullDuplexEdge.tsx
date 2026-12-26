import {
  useInternalNode,
  type Edge,
  type EdgeProps,
} from '@xyflow/react';
import type { EdgeData } from '@netsim/frontend/components/editor/canvas/edge/edge.types';
import {
  LINK_MEDIUM,
} from '@netsim/core/network/Link';
import { Line } from '@netsim/frontend/components/editor/canvas/edge/Line';
import { getOutlineSegment } from '@netsim/frontend/components/editor/canvas/edge/getOutlineSegment';
import {
  add,
  normal,
  scale,
  unit,
} from '@netsim/frontend/lib/vector';

const PATH_SPACING = 7.5; // px

export function FullDuplexEdge({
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

  const { start, end } = segment;

  const direction = unit({
    x: end.x - start.x,
    y: end.y - start.y,
  });

  const perpendicular = normal(direction);

  const directStart = add(start, scale(perpendicular, PATH_SPACING / 2));
  const directEnd = add(end, scale(perpendicular, PATH_SPACING / 2));

  const reverseStart = add(end, scale(perpendicular, -PATH_SPACING / 2));
  const reverseEnd = add(start, scale(perpendicular, -PATH_SPACING / 2));

  const isDashed = data?.link.medium === LINK_MEDIUM.SATELLITE;
  const directFrames = data?.frames.filter((frame) => frame.sourceId === sourceNode.id.toString()) || [];
  const reverseFrames = data?.frames.filter((frame) => frame.sourceId !== sourceNode.id.toString()) || [];

  return (
    <>
      <Line
        id={`${id}::direct`}
        weight={data?.link.weight}
        start={directStart}
        end={directEnd}
        isDashed={isDashed}
        startToEndBufferSize={data?.bufferSizes[source] ?? 0}
        startToEndBufferCapacity={data?.bufferCapacities[source]}
        startToEndFrames={directFrames}
        markerEnd={markerEnd}
        style={style}
      />

      <Line
        id={`${id}::reverse`}
        start={reverseStart}
        end={reverseEnd}
        isDashed={isDashed}
        startToEndBufferSize={data?.bufferSizes[target] ?? 0}
        startToEndBufferCapacity={data?.bufferCapacities[target]}
        startToEndFrames={reverseFrames}
        markerEnd={markerEnd}
        style={style}
      />
    </>
  );
}
