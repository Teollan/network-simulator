import type { Region } from '@netsim/core/network/Region';
import type { Node } from '@netsim/core/network/node/Node';
import type { Link } from '@netsim/core/network/Link';

export interface TopologyDTO {
  regions: Region[];
  nodes: Node[];
  links: Link[];
}
