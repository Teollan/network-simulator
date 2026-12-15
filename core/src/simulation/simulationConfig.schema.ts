import { z } from 'zod';
import { STACK } from '@netsim/core/protocol/ProtocolStack.constants';
import { ROUTING_POLICY } from '@netsim/core/routing/routing.constants';

export const simulationConfigSchema = z.object({
  seed: z.int('Must be a whole number').nonnegative('Must not be negative').optional(),
  stackId: z.enum(STACK),
  routingPolicyId: z.enum(ROUTING_POLICY),
  runUntil: z.number('Must be a number').nonnegative('Must not be negative'),
  maxPacketSize: z.int('Must be a whole number').positive('Must be at least 1'),
  maxHops: z.int('Must be a whole number').positive('Must be at least 1'),
  retransmissionTimeout: z.number('Must be a number').positive('Must be positive').optional(), // ms, TCP only
});

export type SimulationConfig = z.infer<typeof simulationConfigSchema>;
