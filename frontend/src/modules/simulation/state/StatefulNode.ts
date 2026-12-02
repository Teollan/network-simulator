import type { Node } from '@/modules/network/node/Node';
import type {
  BufferSize,
  NodeType,
} from '@/modules/network/node/Node.typedefs';
import type { NetworkProtocol } from '@/modules/protocol/network/NetworkProtocol';
import type { TransportProtocol } from '@/modules/protocol/transport/TransportProtocol';
import type { StatefulLink } from '@/modules/simulation/state/StatefulLink';
import type { StatefulNetwork } from '@/modules/simulation/state/StatefulNetwork';
import type { Frame } from '@/modules/traffic/Frame';
import { Queue } from '@/modules/util/Queue';

export interface Stack {
  transport: () => TransportProtocol;
  network: (host: StatefulNode) => NetworkProtocol;
  // runs once every node and link exists, e.g. for routing to build its tables
  init?: (topology: StatefulNetwork) => void;
}

interface DataByDestination {
  link: StatefulLink;
  buffer: Queue<Frame>;
}

export class StatefulNode implements Node {
  readonly id: number;
  readonly label: string;
  readonly regionId: number;
  readonly type: NodeType;
  readonly bufferSize: BufferSize;

  readonly transportProtocol: TransportProtocol;
  readonly networkProtocol: NetworkProtocol;

  private dataByDestination = new Map<StatefulNode, DataByDestination>();

  constructor(node: Node, stack: Stack) {
    this.id = node.id;
    this.label = node.label;
    this.regionId = node.regionId;
    this.type = node.type;
    this.bufferSize = node.bufferSize;

    this.transportProtocol = stack.transport();
    this.networkProtocol = stack.network(this);
  }

  addLinkTo(destination: StatefulNode, link: StatefulLink) {
    if (this.dataByDestination.has(destination)) {
      throw Error(`Link between nodes [${this.id}] and [${destination.id}] is already defined!`);
    }

    const bufferSize = this.bufferSize.overrides?.[destination.id] ?? this.bufferSize.default;

    this.dataByDestination.set(destination, {
      link,
      buffer: new Queue<Frame>(bufferSize),
    });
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

  getBufferTo(node: StatefulNode): Queue<Frame> {
    const data = this.dataByDestination.get(node);

    if (!data) {
      throw Error('Nodes are not connected!');
    }

    return data.buffer;
  }
}
