import { z } from 'zod';
import { TRANSPORT_PROTOCOL } from '@netsim/core/protocol/transport/TransportData';
import { ROUTING_POLICY } from '@netsim/core/routing/routing.constants';

export const simulationConfigSchema = z.object({
  seed: z.int('Must be a whole number').nonnegative('Must not be negative').optional(),
  transportProtocolId: z.enum(TRANSPORT_PROTOCOL),
  routingPolicyId: z.enum(ROUTING_POLICY),
  runUntil: z.number('Must be a number').nonnegative('Must not be negative'),
  maxPacketSize: z.int('Must be a whole number').positive('Must be at least 1'),
  maxHops: z.int('Must be a whole number').positive('Must be at least 1'),
});

export type SimulationConfig = z.infer<typeof simulationConfigSchema>;
