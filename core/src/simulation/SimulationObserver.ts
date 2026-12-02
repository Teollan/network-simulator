import type { SimulationEvent } from '@km/core/simulation/events/SimulationEvent';

export interface SimulationObserver {
  onEvent(event: SimulationEvent): void;
}
