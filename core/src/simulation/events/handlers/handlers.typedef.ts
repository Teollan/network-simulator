import type {
  SimulationEvent,
  SimulationEventKind,
} from '@netsim/core/simulation/events/SimulationEvent';
import type { Simulation } from '@netsim/core/simulation/Simulation';

export type SimulationEventHandler<K extends SimulationEventKind> = (
  event: SimulationEvent<K>,
  simulation: Simulation
) => void;
