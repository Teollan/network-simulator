import type { Reporter } from '@netsim/core/reporting/Reporter';
import type { SimulationEvent } from '@netsim/core/simulation/events/SimulationEvent';

export class TraceReporter implements Reporter<SimulationEvent[]> {
  private readonly events: SimulationEvent[] = [];

  onEvent(event: SimulationEvent) {
    this.events.push(event);
  }

  report(): SimulationEvent[] {
    return this.events;
  }
}
