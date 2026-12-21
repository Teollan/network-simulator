import { cn } from 'cn';
import {
  getStraightPath,
  useInternalNode,
  type Edge,
  type EdgeProps,
} from '@xyflow/react';
import type { FloatingEdgeData } from '@netsim/frontend/components/editor/canvas/edge/edge.types';
import {
  LINK_MEDIUM,
  LINK_TYPE,
} from '@netsim/core/network/Link';
import { getSegments } from '@netsim/frontend/components/editor/canvas/edge/edge.helpers';

const PACKET_RADIUS = 10; // px
const PATH_SPACING = 5; // px

export type FloatingEdgeProps = EdgeProps<Edge<FloatingEdgeData>>;

export function FloatingEdge({
  id,
  source,
  target,
  markerEnd,
  style,
  data,
}: FloatingEdgeProps) {
  const sourceNode = useInternalNode(source);
  const targetNode = useInternalNode(target);

  if (!sourceNode || !targetNode) {
    return null;
  }

  const isTwoWay = data?.model.type === LINK_TYPE.FULL_DUPLEX;

  const segments = isTwoWay
    ? getSegments(sourceNode, targetNode, PATH_SPACING)
    : getSegments(sourceNode, targetNode);

  if (!segments) {
    return null;
  }

  const paths = segments.map(({ start, end }) => getStraightPath({
    sourceX: start.x,
    sourceY: start.y,
    targetX: end.x,
    targetY: end.y,
  })[0]);

  const isDashed = data?.model.medium === LINK_MEDIUM.SATELLITE;

  return (
    <>
      {paths.map((path, index) => (
        <path
          key={`${id}::${index}`}
          id={`${id}::${index}`}
          className="react-flow__edge-path"
          d={path}
          markerEnd={markerEnd}
          style={style}
          strokeDasharray={isDashed ? '8 4' : undefined}
        />
      ))}

      {data?.packets.map((frame) => {
        const isDirect = frame.sourceId === sourceNode.id.toString();

        const segment = isTwoWay ? segments[isDirect ? 0 : 1] : segments[0];
        const { start, end } = segment;

        const progress = (isTwoWay || isDirect) ? frame.progress : 1 - frame.progress;

        return (
          <circle
            key={frame.id}
            className={cn('stroke-background', frame.isCorrupted ? 'fill-destructive' : 'fill-green-500')}
            cx={start.x + (end.x - start.x) * progress}
            cy={start.y + (end.y - start.y) * progress}
            r={PACKET_RADIUS}
            strokeWidth={1.5}
          />
        );
      })}
    </>
  );
}
