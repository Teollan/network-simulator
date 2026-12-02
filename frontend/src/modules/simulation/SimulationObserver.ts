import type { SimulationEvent } from '@/modules/simulation/events/SimulationEvent';

export interface SimulationObserver {
  onEvent(event: SimulationEvent): void;
}
