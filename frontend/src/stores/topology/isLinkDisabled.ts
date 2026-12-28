import type { Link } from '@netsim/core/network/Link';
import type { Layout } from '@netsim/frontend/stores/topology/topology-store.typedefs';

export const isLinkDisabled = (link: Link, { disabledNodes, disabledLinks }: Layout): boolean => (
  disabledLinks.has(link.id)
  || disabledNodes.has(link.sourceId)
  || disabledNodes.has(link.targetId)
);
