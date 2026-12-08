import type { Reporter } from '@netsim/core/reporting/Reporter';
import {
  PACKET_DROP_REASON,
  SIMULATION_EVENT,
  type PacketDropReason,
  type SimulationEvent,
} from '@netsim/core/simulation/events/SimulationEvent';

export interface DropReport {
  total: number;
  byReason: Record<PacketDropReason, number>;
}

export class DropReporter implements Reporter<DropReport> {
  private readonly byReason = Object.fromEntries(
    Object.values(PACKET_DROP_REASON).map((reason) => [reason, 0]),
  ) as Record<PacketDropReason, number>;

  onEvent(event: SimulationEvent) {
    if (event.kind === SIMULATION_EVENT.NETWORK_DROP) {
      this.byReason[event.data.reason]++;
    }
  }

  report(): DropReport {
    const byReason = { ...this.byReason };

    return {
      total: Object.values(byReason).reduce((sum, count) => sum + count, 0),
      byReason,
    };
  }
}
