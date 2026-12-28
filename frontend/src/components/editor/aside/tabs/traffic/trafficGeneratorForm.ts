import type {
  TrafficGeneratorConfig,
  TrafficGeneratorKind,
} from '@netsim/core/traffic/generator/generator.typedefs';
import type { Transmission } from '@netsim/core/traffic/Transmission';
import {
  DEFAULT_MESSAGE_RATE,
  DEFAULT_MESSAGE_SIZE,
} from '@netsim/core/traffic/traffic.constants';
import { pick } from '@netsim/core/util/functional';

export interface TrafficGeneratorFormValues {
  kind: TrafficGeneratorKind;
  id: number;
  sourceId: number;

  period: number;
  phase: number;
  rate: number;

  destination: {
    kind: 'constant' | 'uniform';
    destinationId: number;
  };
  size: {
    kind: 'constant' | 'range';
    size: number;
    min: number;
    max: number;
  };

  transmissions: Transmission[];
}

export const TRAFFIC_GENERATOR_KIND_LABEL: Record<TrafficGeneratorKind, string> = {
  periodic: 'Periodic',
  poisson: 'Poisson',
  scripted: 'Scripted',
};

export const getNextGeneratorId = (generators: TrafficGeneratorConfig[]): number => (
  Math.max(0, ...generators.map(pick('id'))) + 1
);

export const makeDefaultFormValues = ({
  id,
  sourceId,
}: Pick<TrafficGeneratorFormValues, 'id' | 'sourceId'>): TrafficGeneratorFormValues => ({
  kind: 'poisson',
  id,
  sourceId,

  period: 500,
  phase: 0,
  rate: DEFAULT_MESSAGE_RATE,

  destination: {
    kind: 'uniform',
    destinationId: Number.NaN,
  },
  size: {
    kind: 'constant',
    size: DEFAULT_MESSAGE_SIZE,
    min: 1,
    max: DEFAULT_MESSAGE_SIZE,
  },

  transmissions: [],
});

export const toFormValues = (config: TrafficGeneratorConfig): TrafficGeneratorFormValues => {
  const defaults = makeDefaultFormValues(config);

  if (config.kind === 'scripted') {
    return {
      ...defaults,
      ...config,
    };
  }

  return {
    ...defaults,
    ...config,
    destination: {
      ...defaults.destination,
      ...config.destination,
    },
    size: {
      ...defaults.size,
      ...config.size,
    },
  };
};
