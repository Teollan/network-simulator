import type { FrameOnTheLine } from '@netsim/frontend/components/editor/canvas/edge/edge.types';
import type { Vector } from '@netsim/frontend/lib/vector';
import { getStraightPath } from '@xyflow/react';
import { cn } from 'cn';

const PACKET_RADIUS = 10; // px

export interface LineProps {
  id: string;
  start: Vector;
  end: Vector;
  isDashed?: boolean;
  startToEndFrames?: FrameOnTheLine[];
  endToStartFrames?: FrameOnTheLine[];
}

export const Line = ({
  id,
  start,
  end,
  isDashed = false,
  startToEndFrames = [],
  endToStartFrames = [],
}: LineProps) => {
  const [path] = getStraightPath({
    sourceX: start.x,
    sourceY: start.y,
    targetX: end.x,
    targetY: end.y,
  });

  return (
    <>
      <path
        id={id}
        className="react-flow__edge-path"
        d={path}
        // markerEnd={markerEnd}
        // style={style}
        strokeDasharray={isDashed ? '8 4' : undefined}
      />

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
