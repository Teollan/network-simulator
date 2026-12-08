import { Simulation } from '@netsim/core/simulation/Simulation';
import type {
  DestinationConfig,
  SizeConfig,
  TrafficGeneratorConfig,
} from '@netsim/core/traffic/generator/generator.typedefs';
import { PeriodicTrafficGenerator } from '@netsim/core/traffic/generator/impl/PeriodicTrafficGenerator';
import { PoissonTrafficGenerator } from '@netsim/core/traffic/generator/impl/PoissonTrafficGenerator';
import { ScriptedTrafficGenerator } from '@netsim/core/traffic/generator/impl/ScriptedTrafficGenerator';
import type { TrafficGenerator } from '@netsim/core/traffic/generator/TrafficGenerator';
import { pick } from '@netsim/core/util/functional';
import {
  makeConstantGenerator,
  makeIntegerGenerator,
  makePoolGenerator,
  type Generator,
} from '@netsim/core/util/generator';
import { Random } from 'random';

export function makeTrafficGenerator(
  simulation: Simulation,
) {
  return (config: TrafficGeneratorConfig, idx: number): TrafficGenerator => {
    switch (config.kind) {
      case 'periodic':
        return new PeriodicTrafficGenerator({
          sourceId: config.sourceId,
          period: config.period,
          phase: config.phase,
          sizeGeneratorFn: makeSizeGenerator(config.size, idx, simulation),
          destinationGeneratorFn: makeDestinationGenerator(config.destination, config.sourceId, idx, simulation),
        });
      case 'poisson':
        return new PoissonTrafficGenerator({
          sourceId: config.sourceId,
          lambda: config.rate,
          random: new Random(`${simulation.seed}/traffic/generator::${idx}`),
          sizeGeneratorFn: makeSizeGenerator(config.size, idx, simulation),
          destinationGeneratorFn: makeDestinationGenerator(config.destination, config.sourceId, idx, simulation),
        });
      case 'scripted':
        return new ScriptedTrafficGenerator({
          sourceId: config.sourceId,
          transmissions: config.transmissions,
        });
    }
  };

}

const makeSizeGenerator = (config: SizeConfig, idx: number, simulation: Simulation): Generator<number> => {
  switch (config.kind) {
    case 'constant':
      return makeConstantGenerator(config.size);
    case 'range':
      return makeIntegerGenerator(
        config.min,
        config.max,
        new Random(`${simulation.seed}/traffic/generator::${idx}/size`),
      );
  }
};

const makeDestinationGenerator = (
  config: DestinationConfig,
  sourceId: number,
  idx: number,
  simulation: Simulation,
): Generator<number> => {
  switch (config.kind) {
    case 'constant':
      return makeConstantGenerator(simulation.network.getNode(config.destinationId).id);
    case 'uniform':
      return makePoolGenerator(
        simulation.network.getWorkstations()
          .map(pick('id'))
          .filter((id) => id !== sourceId),
        new Random(`${simulation.seed}/traffic/generator::${idx}/destination`),
      );
  }
};
