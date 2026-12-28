import {
  getLinkComplement,
  isLinkWith,
} from '@netsim/core/network/network.helpers';
import { isWorkstation } from '@netsim/core/network/node/Node.helpers';
import {
  makeStatefulLink,
  type IsBusy,
  type StatefulLink,
} from '@netsim/core/simulation/state/StatefulLink';
import type { ProtocolStack } from '@netsim/core/protocol/ProtocolStack';
import { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';
import type { TopologyDTO } from '@netsim/core/network/TopologyDTO';

export class StatefulNetwork {
  private readonly nodes: StatefulNode[] = [];
  private readonly links: StatefulLink<IsBusy>[] = [];

  constructor(topology: TopologyDTO, makeStack: (host: StatefulNode, topology: StatefulNetwork) => ProtocolStack) {
    this.nodes = topology.nodes.map((node) => new StatefulNode(node, (host) => makeStack(host, this)));
    this.links = topology.links.map(makeStatefulLink);

    for (const source of this.nodes) {
      const nodeLinks = this.getLinksWith(source.id);

      const connections = nodeLinks.map((link) => {
        const destination = this.getNode(getLinkComplement(source.id)(link));

        return {
          link,
          destination,
        };
      });

      for (const { link, destination } of connections) {
        source.addLinkTo(destination, link);
      }
    }
  }

  getNode(id: number): StatefulNode {
    const node = this.nodes.find((node) => node.id === id);

    if (!node) {
      throw Error(`Node with id [${id}] does not exist!`);
    }

    return node;
  }

  getNodes(): StatefulNode[] {
    return [...this.nodes];
  }

  getWorkstation(id: number): StatefulNode {
    const node = this.getNode(id);

    if (!isWorkstation(node)) {
      throw Error(`Node with id [${id}] is not a WORKSTATION`);
    }

    return node;
  }

  getWorkstations(): StatefulNode[] {
    return this.nodes.filter(isWorkstation);
  }

  getLinksWith(nodeId: number) {
    return this.links.filter(isLinkWith(nodeId));
  }
}
