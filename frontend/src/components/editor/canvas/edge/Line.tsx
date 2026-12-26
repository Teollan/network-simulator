import { exists } from '@netsim/core/util/functional';
import type { FrameOnTheLine } from '@netsim/frontend/components/editor/canvas/edge/edge.types';
import {
  add,
  normal,
  scale,
  sub,
  unit,
  type Vector,
} from '@netsim/frontend/lib/vector';
import { useCanvasStore } from '@netsim/frontend/stores/useCanvasStore';
import { getStraightPath } from '@xyflow/react';
import { cn } from 'cn';

const SLOT_OFFSET_ALONG = 25; // px
const SLOT_OFFSET_AWAY = 15; // px
const PACKET_RADIUS = 10; // px

export interface LineProps {
  id: string;
  weight?: number | null;
  start: Vector;
  end: Vector;
  isDashed?: boolean;
  startToEndBufferSize?: number | null;
  startToEndBufferCapacity?: number | null;
  startToEndFrames?: FrameOnTheLine[];
  endToStartBufferSize?: number | null;
  endToStartBufferCapacity?: number | null;
  endToStartFrames?: FrameOnTheLine[];
  markerEnd?: string;
  markerStart?: string;
  style?: React.CSSProperties;
}

export const Line = ({
  id,
  weight,
  start,
  end,
  isDashed = false,
  startToEndBufferSize,
  startToEndBufferCapacity,
  startToEndFrames = [],
  endToStartBufferSize,
  endToStartBufferCapacity,
  endToStartFrames = [],
  markerEnd,
  markerStart,
  style,
}: LineProps) => {
  const {
    shouldShowBuffers,
    shouldShowWeights,
  } = useCanvasStore();

  const [path] = getStraightPath({
    sourceX: start.x,
    sourceY: start.y,
    targetX: end.x,
    targetY: end.y,
  });

  const along = scale(unit(sub(end, start)), SLOT_OFFSET_ALONG);
  const away = scale(normal(unit(sub(end, start))), SLOT_OFFSET_AWAY);
  const mid = scale(add(start, end), 0.5);

  const weightSlot = add(mid, away);
  const startToEndBufferSlot = add(start, add(along, away));
  const endToStartBufferSlot = add(end, scale(add(along, away), -1));

  return (
    <>
      <path
        id={id}
        className="react-flow__edge-path"
        d={path}
        markerStart={markerStart}
        markerEnd={markerEnd}
        style={style}
        strokeDasharray={isDashed ? '8 4' : undefined}
      />

      {shouldShowWeights && exists(weight) && (
        <g transform={`translate(${weightSlot.x}, ${weightSlot.y})`}>
          <text
            textAnchor="middle"
            dominantBaseline="central"
            className="fill-foreground text-xs font-mono"
          >
            {weight}
          </text>
        </g>
      )}

      {shouldShowBuffers && exists(startToEndBufferSize) && (
        <g transform={`translate(${startToEndBufferSlot.x}, ${startToEndBufferSlot.y})`}>
          <text
            textAnchor="middle"
            dominantBaseline="central"
            className="fill-foreground text-xs font-mono"
          >
            {`${startToEndBufferSize}/${startToEndBufferCapacity ?? '∞'}`}
          </text>
        </g>
      )}

      {shouldShowBuffers && exists(endToStartBufferSize) && (
        <g transform={`translate(${endToStartBufferSlot.x}, ${endToStartBufferSlot.y})`}>
          <text
            textAnchor="middle"
            dominantBaseline="central"
            className="fill-foreground text-xs font-mono"
          >
            {`${endToStartBufferSize}/${endToStartBufferCapacity ?? '∞'}`}
          </text>
        </g>
      )}

      {startToEndFrames.map((frame) => (
        <circle
          key={frame.id}
          className={cn('stroke-background', frame.isCorrupted ? 'fill-destructive' : 'fill-green-500')}
          cx={start.x + (end.x - start.x) * frame.progress}
          cy={start.y + (end.y - start.y) * frame.progress}
          r={PACKET_RADIUS}
          strokeWidth={1.5}
        />
      ))}

      {endToStartFrames.map((frame) => (
        <circle
          key={frame.id}
          className={cn('stroke-background', frame.isCorrupted ? 'fill-destructive' : 'fill-green-500')}
          cx={start.x + (end.x - start.x) * (1 - frame.progress)}
          cy={start.y + (end.y - start.y) * (1 - frame.progress)}
          r={PACKET_RADIUS}
          strokeWidth={1.5}
        />
      ))}
    </>
  );
};
