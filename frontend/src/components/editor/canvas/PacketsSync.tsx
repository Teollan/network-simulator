import {
  useEffect,
  type Dispatch,
  type SetStateAction,
} from 'react';
import type { Edge } from '@xyflow/react';
import type {
  EdgePacket,
  FloatingEdgeData,
} from '@netsim/frontend/components/editor/canvas/edge/edge.types';
import { usePlaybackClockStore } from '@netsim/frontend/stores/usePlaybackClockStore';
import { usePlaybackStore } from '@netsim/frontend/stores/usePlaybackStore';

interface PacketsSyncProps {
  setEdges: Dispatch<SetStateAction<Edge<FloatingEdgeData>[]>>;
}

export const PacketsSync = ({ setEdges }: PacketsSyncProps) => {
  const { time } = usePlaybackClockStore();
  const { timeline } = usePlaybackStore();

  useEffect(() => {
    const snapshot = timeline?.snapshotAt(time);
    const frames = snapshot?.framesInFlightByLinkId;

    setEdges((edges) => edges.map((edge) => {
      const previousPackets = edge.data?.packets ?? [];
      const framesInFlight = frames?.get(Number(edge.id)) ?? [];

      if (!previousPackets.length && !framesInFlight.length) {
        return edge;
      }

      const packets = framesInFlight.map<EdgePacket>(({ id, transmission, progress, isCorrupted }) => ({
        id,
        sourceId: transmission.source.id.toString(),
        progress,
        isCorrupted,
      }));

      return {
        ...edge,
        data: {
          ...edge.data,
          packets,
        },
      } as Edge<FloatingEdgeData>;
    }));
  }, [setEdges, timeline, time]);

  return null;
};
