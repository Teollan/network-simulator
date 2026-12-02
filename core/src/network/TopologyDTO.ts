import type { Region } from '@km/core/network/Region';
import type { Node } from '@km/core/network/node/Node';
import type { Link } from '@km/core/network/Link';

export interface TopologyDTO {
  regions: Region[];
  nodes: Node[];
  links: Link[];
}
