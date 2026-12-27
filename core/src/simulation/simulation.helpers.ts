import type { Link } from '@netsim/core/network/Link';
import {
  LENGTH_PER_WEIGHT_BY_MEDIUM,
  SIGNAL_SPEED_BY_MEDIUM,
} from '@netsim/core/simulation/simulation.constants';

export const getPropagationDelay = ({ weight, medium }: Pick<Link, 'weight' | 'medium'>): number => {
  const length = weight * LENGTH_PER_WEIGHT_BY_MEDIUM[medium];
  const speed = SIGNAL_SPEED_BY_MEDIUM[medium];

  return length / speed;
};
