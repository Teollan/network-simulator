import { isWorkstation } from '@netsim/core/network/node/Node.helpers';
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
import type { TopologyDTO } from '@netsim/core/network/TopologyDTO';

export function makeTrafficGenerator(
  seed: number,
  topology: TopologyDTO,
) {
  return (config: TrafficGeneratorConfig): TrafficGenerator => {
    switch (config.kind) {
      case 'periodic':
        return new PeriodicTrafficGenerator({
          sourceId: config.sourceId,
          period: config.period,
          phase: config.phase,
          sizeGeneratorFn: makeSizeGenerator(config.size, config.id, seed),
          destinationGeneratorFn: makeDestinationGenerator(config.destination, config.sourceId, config.id, seed, topology),
        });
      case 'poisson':
        return new PoissonTrafficGenerator({
          sourceId: config.sourceId,
          lambda: config.rate,
          random: new Random(`${seed}/traffic/generator::${config.id}`),
          sizeGeneratorFn: makeSizeGenerator(config.size, config.id, seed),
          destinationGeneratorFn: makeDestinationGenerator(config.destination, config.sourceId, config.id, seed, topology),
        });
      case 'scripted':
        return new ScriptedTrafficGenerator({
          sourceId: config.sourceId,
          transmissions: config.transmissions,
        });
    }
  };

}

const makeSizeGenerator = (config: SizeConfig, generatorId: number, seed: number): Generator<number> => {
  switch (config.kind) {
    case 'constant':
      return makeConstantGenerator(config.size);
    case 'range':
      return makeIntegerGenerator(
        config.min,
        config.max,
        new Random(`${seed}/traffic/generator::${generatorId}/size`),
      );
  }
};

const makeDestinationGenerator = (
  config: DestinationConfig,
  sourceId: number,
  generatorId: number,
  seed: number,
  topology: TopologyDTO,
): Generator<number> => {
  switch (config.kind) {
    case 'constant':
      if (!topology.nodes.some(({ id }) => id === config.destinationId)) {
        throw Error(`Node with id [${config.destinationId}] does not exist!`);
      }

      return makeConstantGenerator(config.destinationId);
    case 'uniform':
      return makePoolGenerator(
        topology.nodes
          .filter(isWorkstation)
          .map(pick('id'))
          .filter((id) => id !== sourceId),
        new Random(`${seed}/traffic/generator::${generatorId}/destination`),
      );
  }
};
