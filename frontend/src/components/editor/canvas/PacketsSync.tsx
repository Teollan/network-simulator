import {
  useEffect,
  type Dispatch,
  type SetStateAction,
} from 'react';
import type { Edge } from '@xyflow/react';
import type {
  FrameOnTheLine,
  EdgeData,
} from '@netsim/frontend/components/editor/canvas/edge/edge.types';
import { usePlaybackClockStore } from '@netsim/frontend/stores/usePlaybackClockStore';
import { usePlaybackStore } from '@netsim/frontend/stores/usePlaybackStore';

interface PacketsSyncProps {
  setEdges: Dispatch<SetStateAction<Edge<EdgeData>[]>>;
}

export const PacketsSync = ({ setEdges }: PacketsSyncProps) => {
  const { time } = usePlaybackClockStore();
  const { timeline } = usePlaybackStore();

  useEffect(() => {
    const snapshot = timeline?.snapshotAt(time);
    const frames = snapshot?.framesInFlightByLinkId;

    setEdges((edges) => edges.map((edge) => {
      const previousPackets = edge.data?.frames ?? [];
      const framesInFlight = frames?.get(Number(edge.id)) ?? [];

      if (!previousPackets.length && !framesInFlight.length) {
        return edge;
      }

      const packets = framesInFlight.map<FrameOnTheLine>(({ id, transmission, progress, isCorrupted }) => ({
        id,
        sourceId: transmission.source.id.toString(),
        progress,
        isCorrupted,
      }));

      return {
        ...edge,
        data: {
          ...edge.data,
          frames: packets,
        },
      } as Edge<EdgeData>;
    }));
  }, [setEdges, timeline, time]);

  return null;
};
