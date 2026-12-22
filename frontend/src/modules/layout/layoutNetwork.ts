import Elk from 'elkjs/lib/elk.bundled.js';
import type { ElkNode } from 'elkjs';
import type { XYPosition } from '@xyflow/react';
import { networkLinkToElkEdge } from '@netsim/frontend/modules/layout/networkLinkToElkEdge';
import { networkNodeToElkNode } from '@netsim/frontend/modules/layout/networkNodeToElkNode';
import { ELK_LAYOUT_OPTIONS } from '@netsim/frontend/modules/layout/layout.constants';
import type { Topology } from '@netsim/core/network/Topology';

const elk = new Elk();

export type LayoutPositions = Map<number, XYPosition>;

export const layoutNetwork = async (topology: Topology): Promise<LayoutPositions> => {
  const graph: ElkNode = {
    id: 'root',
    layoutOptions: ELK_LAYOUT_OPTIONS.STRESS,
    children: topology.getNodes().map(networkNodeToElkNode),
    edges: topology.getLinks().map(networkLinkToElkEdge),
  };

  const { children = [] } = await elk.layout(graph);

  return new Map(children.map(
    ({ id, x = 0, y = 0 }) => [Number(id), {
      x,
      y,
    }]),
  );
};
