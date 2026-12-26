import type { Node } from '@netsim/core/network/node/Node';
import type {
  BufferCapacity,
  NodeType,
} from '@netsim/core/network/node/Node.typedefs';
import type { ProtocolStack } from '@netsim/core/protocol/ProtocolStack';
import type { StatefulLink } from '@netsim/core/simulation/state/StatefulLink';

interface DataByDestination {
  link: StatefulLink;
}

export class StatefulNode implements Node {
  readonly id: number;
  readonly label: string;
  readonly regionId: number | null;
  readonly type: NodeType;
  readonly bufferSize: BufferCapacity;

  readonly stack: ProtocolStack;

  private dataByDestination = new Map<StatefulNode, DataByDestination>();

  constructor(node: Node, makeStack: (host: StatefulNode) => ProtocolStack) {
    this.id = node.id;
    this.label = node.label;
    this.regionId = node.regionId;
    this.type = node.type;
    this.bufferSize = node.bufferSize;

    this.stack = makeStack(this);
  }

  addLinkTo(destination: StatefulNode, link: StatefulLink) {
    if (this.dataByDestination.has(destination)) {
      throw Error(`Link between nodes [${this.id}] and [${destination.id}] is already defined!`);
    }

    this.dataByDestination.set(destination, { link });
  }

  getAdjacentNodes(): StatefulNode[] {
    return [...this.dataByDestination.keys()];
  }

  getLinkTo(node: StatefulNode): StatefulLink<boolean> {
    const data = this.dataByDestination.get(node);

    if (!data) {
      throw Error('Nodes are not connected!');
    }

    return data.link.getProxy(node);
  }
}
