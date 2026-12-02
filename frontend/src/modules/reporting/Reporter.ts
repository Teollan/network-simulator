import type { SimulationObserver } from '@/modules/simulation/SimulationObserver';

export interface Reporter<R> extends SimulationObserver {
  report(): R;
}
