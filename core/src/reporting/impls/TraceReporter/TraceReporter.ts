import type { Reporter } from '@km/core/reporting/Reporter';
import type { SimulationEvent } from '@km/core/simulation/events/SimulationEvent';

export class TraceReporter implements Reporter<SimulationEvent[]> {
  private readonly events: SimulationEvent[] = [];

  onEvent(event: SimulationEvent) {
    this.events.push(event);
  }

  report(): SimulationEvent[] {
    return this.events;
  }
}
