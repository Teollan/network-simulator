import type { Node } from '@netsim/core/network/node/Node';
import type { Link } from '@netsim/core/network/Link';

export interface TopologyDTO {
  readonly nodes: Node[];
  readonly links: Link[];
}
