import { isWorkstation } from '@netsim/core/network/node/Node.helpers';
import type {
  RoutingOptions,
  RoutingPolicy,
} from '@netsim/core/routing/RoutingPolicy';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';
import type { Random } from 'random';

export class HotPotatoRP implements RoutingPolicy {
  private readonly random: Random;

  constructor(random: Random) {
    this.random = random;
  }

  route(options: RoutingOptions) {
    const { host, previous, destination } = options;

    const excluded = new Set(options.exclude);
    const isAllowed = (node: StatefulNode) => !excluded.has(node) && (node === destination || !isWorkstation(node));

    const candidates = host
      .getAdjacentNodes()
      .filter((node) => node !== previous && isAllowed(node));

    if (!candidates.length) {
      return previous && isAllowed(previous) ? [previous] : [];
    }

    if (candidates.includes(destination)) {
      return [destination];
    }

    const getBufferLength = (candidate: StatefulNode) => {
      const link = host.getLinkTo(candidate);
      const queueLength = host.stack.dataLink.getQueueLength(candidate);

      return queueLength + (link.isBusy ? 1 : 0);
    };

    const bestCandidate = this.random.shuffle(candidates).sort((a, b) => (
      getBufferLength(a) - getBufferLength(b)
    ))[0];

    return [bestCandidate];
  }
};
