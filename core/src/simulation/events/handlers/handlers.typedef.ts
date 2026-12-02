import type {
  SimulationEvent,
  SimulationEventKind,
} from '@km/core/simulation/events/SimulationEvent';
import type { Simulation } from '@km/core/simulation/Simulation';

export type SimulationEventHandler<K extends SimulationEventKind> = (
  event: SimulationEvent<K>,
  simulation: Simulation
) => void;
