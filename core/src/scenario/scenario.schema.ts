import { z } from 'zod';
import { topologySpecSchema } from '@netsim/core/network/builder/topologySpec.schema';
import { simulationConfigSchema } from '@netsim/core/simulation/simulationConfig.schema';
import { trafficGeneratorSchema } from '@netsim/core/traffic/generator/trafficGenerator.schema';

export const scenarioSchema = z.object({
  seed: z.int('Must be a whole number').nonnegative('Must not be negative'),
  topology: topologySpecSchema,
  traffic: z.object({
    generators: z.array(trafficGeneratorSchema),
  }),
  simulation: simulationConfigSchema.omit({ seed: true }).extend({
    retransmissionTimeout: z.number('Must be a number').positive('Must be positive').optional(), // ms
    lapbT1: z.number('Must be a number').positive('Must be positive').optional(), // ms
  }),
});

export type Scenario = z.infer<typeof scenarioSchema>;
