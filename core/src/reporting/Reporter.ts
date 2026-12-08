import type { SimulationObserver } from '@netsim/core/simulation/SimulationObserver';

export interface Reporter<R> extends SimulationObserver {
  report(): R;
}
