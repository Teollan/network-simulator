import type { SimulationApplicationLowerBoundary } from '@netsim/core/protocol/application/impl/SimulationApplicationProtocol/SimulationApplicationProtocol.services';
import { LAYER } from '@netsim/core/protocol/Layer';
import type { Reporter } from '@netsim/core/reporting/Reporter';
import {
  SIMULATION_EVENT,
  type SimulationEvent,
} from '@netsim/core/simulation/events/SimulationEvent';

export interface MessageRecord {
  id: string;
  source: string; // label
  destination: string; // label
  size: number; // bytes
  sentAt: number; // ms
  deliveredAt: number | null; // ms
}

export class MessageReporter implements Reporter<MessageRecord[]> {
  private readonly records = new Map<string, MessageRecord>();

  onEvent(event: SimulationEvent) {
    switch (event.kind) {
      case SIMULATION_EVENT.REQUEST: {
        if (event.data.protocol.layer !== LAYER.TRANSPORT) {
          break;
        }

        const { data, context } = event.data.request as SimulationApplicationLowerBoundary['request'];

        this.records.set(data.id, {
          id: data.id,
          source: context.source.label,
          destination: context.destination.label,
          size: data.length,
          sentAt: event.time,
          deliveredAt: null,
        });
        break;
      }

      case SIMULATION_EVENT.INDICATION: {
        if (event.data.protocol.layer !== LAYER.APPLICATION) {
          break;
        }

        const { data } = event.data.indication as SimulationApplicationLowerBoundary['indication'];
        const record = this.records.get(data.id);

        if (record && record.deliveredAt === null) {
          record.deliveredAt = event.time;
        }
        break;
      }
    }
  }

  report(): MessageRecord[] {
    return [...this.records.values()].map((record) => ({ ...record }));
  }
}
