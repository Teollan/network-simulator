import type { Transmission } from '@netsim/core/traffic/Transmission';

export interface TrafficGenerator {
  readonly sourceId: number;

  next(): Transmission | null;
}
