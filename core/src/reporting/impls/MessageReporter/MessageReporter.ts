import type { Reporter } from '@netsim/core/reporting/Reporter';
import {
  SIMULATION_EVENT,
  type SimulationEvent,
} from '@netsim/core/simulation/events/SimulationEvent';

export interface MessageRecord {
  id: number;
  source: string; // label
  destination: string; // label
  size: number; // bytes
  sentAt: number; // ms
  deliveredAt: number | null; // ms
}

export class MessageReporter implements Reporter<MessageRecord[]> {
  private readonly records = new Map<number, MessageRecord>();

  onEvent(event: SimulationEvent) {
    switch (event.kind) {
      case SIMULATION_EVENT.APPLICATION_SEND: {
        const { source, destination, data } = event.data.message;

        this.records.set(data.id, {
          id: data.id,
          source: source.label,
          destination: destination.label,
          size: data.length,
          sentAt: event.time,
          deliveredAt: null,
        });
        break;
      }

      case SIMULATION_EVENT.APPLICATION_RECEIVE: {
        const record = this.records.get(event.data.message.id);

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
