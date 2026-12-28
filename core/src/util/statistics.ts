import { odd } from '@netsim/core/util/functional';

export const mean = (values: number[]): number => {
  const sum = values.reduce((sum, value) => sum + value, 0);

  return sum / values.length;
};

export const median = (values: number[]): number => {
  const sorted = values.toSorted((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);

  if (odd(sorted.length)) {
    return sorted[middle];
  }

  return mean([sorted[middle - 1], sorted[middle]]);
};
