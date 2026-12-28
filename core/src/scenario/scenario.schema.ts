import { z } from 'zod';
import { topologySpecSchema } from '@netsim/core/network/builder/topologySpec.schema';
import { simulationConfigSchema } from '@netsim/core/simulation/simulationConfig.schema';
import { trafficGeneratorSchema } from '@netsim/core/traffic/generator/trafficGenerator.schema';

export const scenarioSchema = z.object({
  seed: z.int('Must be a whole number').nonnegative('Must not be negative'),
  topology: topologySpecSchema,
  traffic: z.object({
    generators: z.array(trafficGeneratorSchema).superRefine((generators, ctx) => {
      const seen = new Set<number>();

      generators.forEach(({ id }, idx) => {
        if (seen.has(id)) {
          ctx.addIssue({
            code: 'custom',
            message: `Generator id ${id} is already taken`,
            path: [idx, 'id'],
          });
        }

        seen.add(id);
      });
    }),
  }),
  simulation: simulationConfigSchema.omit({ seed: true }).extend({
    lapbT1: z.number('Must be a number').positive('Must be positive').optional(), // ms
  }),
});

export type Scenario = z.infer<typeof scenarioSchema>;
