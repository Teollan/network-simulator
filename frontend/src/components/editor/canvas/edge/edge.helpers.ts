import {
  getOutlineSegment,
  type Segment,
} from '@netsim/frontend/components/editor/canvas/edge/getOutlineSegment';
import {
  add,
  normal,
  scale,
  unit,
} from '@netsim/frontend/lib/vector';
import {
  type InternalNode,
  type Node,
} from '@xyflow/react';

export function getSegments(
  source: InternalNode<Node>,
  target: InternalNode<Node>,
  spacing?: number,
): Segment[] | null {
  const segment = getOutlineSegment(source, target);

  if (!segment) {
    return null;
  }

  const { start, end } = segment;

  if (!spacing) {
    return [{
      start,
      end,
    }];
  }

  const direction = unit({
    x: end.x - start.x,
    y: end.y - start.y,
  });

  const perpendicular = normal(direction);

  const directStart = add(start, scale(perpendicular, spacing / 2));
  const directEnd = add(end, scale(perpendicular, spacing / 2));

  const reverseStart = add(end, scale(perpendicular, -spacing / 2));
  const reverseEnd = add(start, scale(perpendicular, -spacing / 2));

  return [
    {
      start: directStart,
      end: directEnd,
    },
    {
      start: reverseStart,
      end: reverseEnd,
    },
  ];
}
