import type { Transmission } from '@km/core/traffic/Transmission';

export interface TrafficGenerator {
  readonly sourceId: number;

  next(): Transmission | null;
}
