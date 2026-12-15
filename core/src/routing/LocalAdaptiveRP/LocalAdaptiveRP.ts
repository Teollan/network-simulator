import { isWorkstation } from '@netsim/core/network/node/Node.helpers';
import { type Link } from '@netsim/core/network/Link';
import type {
  RoutingOptions,
  RoutingPolicy,
} from '@netsim/core/routing/RoutingPolicy';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';
import { PriorityQueue } from '@netsim/core/util/PriorityQueue/PriorityQueue';
import {
  DEFAULT_CONGESTION_AVOIDANCE_FACTOR,
  DEFAULT_METRIC,
  LINK_TYPE_FACTOR,
} from '@netsim/core/routing/LocalAdaptiveRP/LocalAdaptiveRP.constants';
import type { StatefulNetwork } from '@netsim/core/simulation/state/StatefulNetwork';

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

  init(topology: StatefulNetwork) {
    const nodes = topology.getNodes();

    const distancesByNode = new Map(nodes.map((node) =>
      [node, this.computeDistances(node, topology)],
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

  private computeDistances(source: StatefulNode, topology: StatefulNetwork): Map<StatefulNode, number> {
    const nodes = topology.getNodes();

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

  route(options: RoutingOptions) {
    const { previous, destination, host } = options;

    const excluded = new Set(options.exclude);
    const isAllowed = (node: StatefulNode) => !excluded.has(node) && (node === destination || !isWorkstation(node));

    const candidates = host
      .getAdjacentNodes()
      .filter((node) => node !== previous && isAllowed(node));

    if (!candidates.length) {
      return previous && isAllowed(previous) ? [previous] : [];
    }

    const [nextHop] = candidates
      .map((candidate): [StatefulNode, number] => [
        candidate,
        this.computeCost(host, candidate, destination),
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
    const queueLength = source.stack.dataLink.getQueueLength(destination);

    const linkTypeFactor = LINK_TYPE_FACTOR[link.type];
    const bufferSizeFactor = queueLength + (link.isBusy ? 1 : 0);

    return this.congestionAvoidanceFactor * linkTypeFactor * bufferSizeFactor;
  }
}
