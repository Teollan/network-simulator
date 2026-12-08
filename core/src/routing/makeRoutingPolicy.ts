import { HotPotatoRP } from '@netsim/core/routing/HotPotatoRP';
import {
  LocalAdaptiveRP,
  type LocalAdaptiveRPConfig,
} from '@netsim/core/routing/LocalAdaptiveRP/LocalAdaptiveRP';
import { ROUTING_POLICY } from '@netsim/core/routing/routing.constants';
import { Random } from 'random';

// policy-specific options are optional, each policy falls back to its own defaults
export type RoutingPolicyConfig =
  | { kind: typeof ROUTING_POLICY.HOT_POTATO }
  | { kind: typeof ROUTING_POLICY.LOCAL_ADAPTIVE } & Partial<LocalAdaptiveRPConfig>;

// the seed gives randomized policies their own reproducible stream
export const makeRoutingPolicy = (config: RoutingPolicyConfig, seed: number) => {
  switch (config.kind) {
    case ROUTING_POLICY.HOT_POTATO:
      return new HotPotatoRP(new Random(`${seed}/routing`));
    case ROUTING_POLICY.LOCAL_ADAPTIVE:
      return new LocalAdaptiveRP(config);
  }
};
