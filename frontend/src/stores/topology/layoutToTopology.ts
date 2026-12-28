import type { Layout } from '@netsim/frontend/stores/topology/topology-store.typedefs';
import type { TopologyDTO } from '@netsim/core/network/TopologyDTO';
import { isLinkDisabled } from '@netsim/frontend/stores/topology/isLinkDisabled';

export function layoutToTopology(layout: Layout): TopologyDTO {
  const nodes = layout.topology.getNodes()
    .filter((node) => !layout.disabledNodes.has(node.id));

  const links = layout.topology.getLinks()
    .filter((link) => !isLinkDisabled(link, layout));

  return {
    nodes,
    links,
  };
}
