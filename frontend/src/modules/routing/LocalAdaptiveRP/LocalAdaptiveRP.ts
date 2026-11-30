import { type Link } from '@/modules/network/Link';
import type {
  RoutingOptions,
  RoutingPolicy,
} from '@/modules/routing/RoutingPolicy';
import type { Simulation } from '@/modules/simulation/Simulation';
import type { StatefulNode } from '@/modules/simulation/state/StatefulNode';
import { PriorityQueue } from '@/modules/util/PriorityQueue/PriorityQueue';
import {
  DEFAULT_CONGESTION_AVOIDANCE_FACTOR,
  DEFAULT_METRIC,
  LINK_TYPE_FACTOR,
} from '@/modules/routing/LocalAdaptiveRP/LocalAdaptiveRP.constants';

export interface LocalAdaptiveRPConfig {
  congestionAvoidanceFactor: number;
  metric: LinkMetric;
}

export type LinkMetric = (link: Link) => number;

export interface LocalAdaptiveNodeState {
  routes: Map<StatefulNode, Map<StatefulNode, number>>;
}

type State = LocalAdaptiveNodeState;

interface DijkstraRecord {
  distance: number;
  node: StatefulNode | null;
}

export class LocalAdaptiveRP implements RoutingPolicy {
  private readonly congestionAvoidanceFactor: number;
  private readonly metric: LinkMetric;

  private statesByNode = new Map<StatefulNode, State>();

  constructor({
    congestionAvoidanceFactor = DEFAULT_CONGESTION_AVOIDANCE_FACTOR,
    metric = DEFAULT_METRIC,
  }: Partial<LocalAdaptiveRPConfig> = {}) {
    this.congestionAvoidanceFactor = congestionAvoidanceFactor;
    this.metric = metric;
  }

  init(simulation: Simulation) {
    const nodes = simulation.network.getNodes();

    const distancesByNode = new Map(nodes.map((node) =>
      [node, this.computeDistances(node, simulation)],
    ));

    for (const node of nodes) {
      this.statesByNode.set(
        node,
        this.computeState(node, nodes, distancesByNode),
      );
    }
  }

  private computeState(
    source: StatefulNode,
    nodes: StatefulNode[],
    distancesByNode: Map<StatefulNode, Map<StatefulNode, number>>,
  ): State {
    const routes = new Map<StatefulNode, Map<StatefulNode, number>>();

    for (const destination of nodes) {
      if (destination === source) {
        continue;
      }

      const distancesByTransit = new Map<StatefulNode, number>(source
        .getAdjacentNodes()
        .map((transit) => {
          const sourceToTransit = this.metric(source.getLinkTo(transit));

          const transitDistanceTable = distancesByNode.get(transit)!;
          const transitToDestination = transitDistanceTable.get(destination)!;

          return [transit, sourceToTransit + transitToDestination];
        }));

      routes.set(destination, distancesByTransit);
    }

    return { routes };
  }

  private computeDistances(source: StatefulNode, simulation: Simulation): Map<StatefulNode, number> {
    const nodes = simulation.network.getNodes();

    const distancesByNode = new Map<StatefulNode, number>(nodes.map((node) => [node, Infinity]));

    distancesByNode.set(source, 0);

    const queue = new PriorityQueue<DijkstraRecord>((a, b) => a.distance - b.distance);

    queue.push({
      distance: 0,
      node: source,
    });

    while (!queue.isEmpty()) {
      const { distance, node } = queue.pop()!;

      if (!node) {
        throw Error('Malformed Dijkstra queue!');
      }

      // If already have a shorter path - continue
      if (distance > distancesByNode.get(node)!) {
        continue;
      }

      for (const neighbor of node.getAdjacentNodes()) {
        const weight = this.metric(node.getLinkTo(neighbor));

        if ((distance + weight) < distancesByNode.get(neighbor)!) {
          distancesByNode.set(neighbor, distance + weight);

          queue.push({
            distance: distance + weight,
            node: neighbor,
          });
        }
      }
    }

    return distancesByNode;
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
    const distance = this.lookupDistance(source, transit, destination);
    const delay = this.estimateDelay(source, transit);

    return distance + delay;
  }

  lookupDistance(
    source: StatefulNode,
    transit: StatefulNode,
    destination: StatefulNode,
  ): number {
    const state = this.statesByNode.get(source)!;
    const distancesByTransit = state.routes.get(destination)!;
    const distance = distancesByTransit.get(transit)!;

    return distance;
  }

  lookupShortestDistance(source: StatefulNode, destination: StatefulNode): number {
    if (source === destination) {
      return 0;
    }

    const state = this.statesByNode.get(source)!;
    const distancesByTransit = state.routes.get(destination)!;

    return Math.min(...distancesByTransit.values());
  }

  private estimateDelay(source: StatefulNode, destination: StatefulNode) {
    const link = source.getLinkTo(destination);
    const buffer = source.getBufferTo(destination);

    const linkTypeFactor = LINK_TYPE_FACTOR[link.type];
    const bufferSizeFactor = buffer.length + (link.isBusy ? 1 : 0);

    return this.congestionAvoidanceFactor * linkTypeFactor * bufferSizeFactor;
  }
}
