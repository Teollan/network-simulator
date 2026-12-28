import type { SimulationEvent } from '@netsim/core/simulation/events/SimulationEvent';
import type { Simulation } from '@netsim/core/simulation/Simulation';

export interface SimulationObserver {
  onInit?(simulation: Simulation): void;
  onEvent(event: SimulationEvent): void;
}
