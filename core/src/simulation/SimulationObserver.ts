import type { SimulationEvent } from '@netsim/core/simulation/events/SimulationEvent';

export interface SimulationObserver {
  onEvent(event: SimulationEvent): void;
}
