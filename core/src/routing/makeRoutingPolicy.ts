import {
  LocalAdaptiveRP,
  type LocalAdaptiveRPConfig,
} from '@netsim/core/routing/LocalAdaptiveRP/LocalAdaptiveRP';
import { ROUTING_POLICY } from '@netsim/core/routing/routing.constants';

export type RoutingPolicyConfig = { kind: typeof ROUTING_POLICY.LOCAL_ADAPTIVE } & Partial<LocalAdaptiveRPConfig>;

export const makeRoutingPolicy = (config: RoutingPolicyConfig) => {
  switch (config.kind) {
    case ROUTING_POLICY.LOCAL_ADAPTIVE:
      return new LocalAdaptiveRP(config);
  }
};
