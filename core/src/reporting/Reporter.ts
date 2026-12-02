import type { SimulationObserver } from '@km/core/simulation/SimulationObserver';

export interface Reporter<R> extends SimulationObserver {
  report(): R;
}
