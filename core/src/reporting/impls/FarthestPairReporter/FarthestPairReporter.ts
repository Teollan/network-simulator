import type { SimulationApplicationLowerBoundary } from '@netsim/core/protocol/application/impl/SimulationApplicationProtocol/SimulationApplicationProtocol.services';
import { LAYER } from '@netsim/core/protocol/Layer';
import type { Reporter } from '@netsim/core/reporting/Reporter';
import {
  SIMULATION_EVENT,
  type SimulationEvent,
} from '@netsim/core/simulation/events/SimulationEvent';
import type { Simulation } from '@netsim/core/simulation/Simulation';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';
import {
  mean,
  median,
} from '@netsim/core/util/statistics';

interface FarthestPair {
  workstations: [StatefulNode, StatefulNode];
  cost: number;
}

export interface FarthestPairReport {
  workstations: [string, string]; // labels
  cost: number;
  sent: number;
  delivered: number;
  delay: {
    mean: number;
    median: number;
  } | null;
}

export class FarthestPairReporter implements Reporter<FarthestPairReport | null> {
  private pair: FarthestPair | null = null;
  private readonly sentAtByMessageId = new Map<string, number>();
  private readonly delayByMessageId = new Map<string, number>();

  // TODO: stop reinventing the wheel and impl a simple Dijkstra router
  onInit(simulation: Simulation) {
    const workstations = simulation.network.getWorkstations();

    let farthest: FarthestPair | null = null;

    for (const [idx, source] of workstations.entries()) {
      const table = source.stack.network.getRoutingTable();

      for (const destination of workstations.slice(idx + 1)) {
        const cost = Math.min(...table.get(destination)?.values() ?? []);

        if (Number.isFinite(cost) && (!farthest || cost > farthest.cost)) {
          farthest = {
            workstations: [source, destination],
            cost,
          };
        }
      }
    }

    this.pair = farthest;
  }

  onEvent(event: SimulationEvent) {
    switch (event.kind) {
      case SIMULATION_EVENT.REQUEST: {
        if (event.data.protocol.layer !== LAYER.TRANSPORT) {
          break;
        }

        const { data, context } = event.data.request as SimulationApplicationLowerBoundary['request'];

        if (
          this.pair?.workstations.includes(context.source)
          && this.pair.workstations.includes(context.destination)
        ) {
          this.sentAtByMessageId.set(data.id, event.time);
        }
        break;
      }

      case SIMULATION_EVENT.INDICATION: {
        if (event.data.protocol.layer !== LAYER.APPLICATION) {
          break;
        }

        const { data } = event.data.indication as SimulationApplicationLowerBoundary['indication'];
        const sentAt = this.sentAtByMessageId.get(data.id);

        if (sentAt !== undefined && !this.delayByMessageId.has(data.id)) {
          this.delayByMessageId.set(data.id, event.time - sentAt);
        }
        break;
      }
    }
  }

  report(): FarthestPairReport | null {
    if (!this.pair) {
      return null;
    }

    const { workstations: [a, b], cost } = this.pair;
    const delays = [...this.delayByMessageId.values()];

    return {
      workstations: [a.label, b.label],
      cost,
      sent: this.sentAtByMessageId.size,
      delivered: this.delayByMessageId.size,
      delay: delays.length
        ? {
          mean: mean(delays),
          median: median(delays),
        }
        : null,
    };
  }
}
