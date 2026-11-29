import { LINK_TYPE } from '@/modules/network/Link';
import type {
  RoutingOptions,
  RoutingPolicy,
} from '@/modules/routing/RoutingPolicy';
import type { Simulation } from '@/modules/simulation/Simulation';
import type { StatefulNode } from '@/modules/simulation/state/StatefulNode';
import { PriorityQueue } from '@/modules/util/PriorityQueue/PriorityQueue';
import { DEFAULT_CONGESTION_AVOIDANCE_FACTOR } from '@/modules/routing/routing.constants';

export interface LocalAdaptiveRPConfig {
  congestionAvoidanceFactor: number;
}

export interface LocalAdaptiveNodeState {
  table: Map<StatefulNode, DijkstraRecord>;
}

type State = LocalAdaptiveNodeState;

interface DijkstraRecord {
  distance: number;
  node: StatefulNode | null;
}

export class LocalAdaptiveRP implements RoutingPolicy {
  private readonly congestionAvoidanceFactor: number;
  private statesByNode = new Map<StatefulNode, State>();

  constructor({
    congestionAvoidanceFactor = DEFAULT_CONGESTION_AVOIDANCE_FACTOR,
  }: Partial<LocalAdaptiveRPConfig> = {}) {
    this.congestionAvoidanceFactor = congestionAvoidanceFactor;
  }

  init(simulation: Simulation) {
    for (const node of simulation.network.getNodes()) {
      this.statesByNode.set(node, this.computeState(node, simulation));
    }
  }

  private computeState(thisNode: StatefulNode, simulation: Simulation): State {
    const nodes = simulation.network.getNodes();

    const table = new Map<StatefulNode, DijkstraRecord>(nodes.map((node) => [node, {
      distance: Infinity,
      node: null,
    }]));

    table.set(thisNode, {
      distance: 0,
      node: null,
    });

    const queue = new PriorityQueue<DijkstraRecord>((a, b) => a.distance - b.distance);

    queue.push({
      distance: 0,
      node: thisNode,
    });

    while (!queue.isEmpty()) {
      const { distance, node } = queue.pop()!;

      if (!node) {
        throw Error('Malformed Dijkstra queue!');
      }

      // If already have a shorter path - continue
      if (distance > table.get(node)!.distance) {
        continue;
      }

      for (const neighbor of node.getAdjacentNodes()) {
        const weight = node.getLinkTo(neighbor)!.weight;

        if (distance + weight < table.get(neighbor)!.distance) {
          table.set(neighbor, {
            distance: distance + weight,
            node,
          });

          queue.push({
            distance: distance + weight,
            node: neighbor,
          });
        }
      }
    }

    return {
      table,
    };
  }

  route(options: RoutingOptions, _: Simulation) {
    const { source, destination, thisNode } = options;

    const candidates = thisNode
      .getAdjacentNodes()
      .filter((node) => node !== source);

    if (!candidates.length) {
      return source ? [source] : [];
    }

    const [nextHop] = candidates
      .map((candidate): [StatefulNode, number] => [
        candidate,
        this.computeCost(thisNode, candidate, destination),
      ])
      .sort(([, a], [, b]) => a - b)
      .at(0)!;

    return [nextHop];
  }

  private computeCost(
    source: StatefulNode,
    transit: StatefulNode,
    destination: StatefulNode,
  ) {
    const weight = this.lookupWeight(source, transit);
    const delay = this.estimateDelay(source, transit);
    const distance = this.lookupDistance(transit, destination);

    return weight + distance + delay;
  }

  lookupDistance(source: StatefulNode, destination: StatefulNode) {
    const { table } = this.statesByNode.get(source)!;

    return table.get(destination)!.distance;
  }

  private lookupWeight(source: StatefulNode, destination: StatefulNode) {
    const link = source.getLinkTo(destination);

    return link.weight;
  }

  private estimateDelay(source: StatefulNode, destination: StatefulNode) {
    const link = source.getLinkTo(destination);
    const buffer = source.getBufferTo(destination);

    const LINK_TYPE_FACTOR = {
      [LINK_TYPE.FULL_DUPLEX]: 1,
      // Assume half-duplex links have the same number of frames queued on the other side
      [LINK_TYPE.HALF_DUPLEX]: 2,
    };

    const linkTypeFactor = LINK_TYPE_FACTOR[link.type];
    const bufferSizeFactor = buffer.length + (link.isBusy ? 1 : 0);

    return this.congestionAvoidanceFactor * linkTypeFactor * bufferSizeFactor;
  }
}
