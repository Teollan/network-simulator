export const ROUTING_POLICY = {
  LOCAL_ADAPTIVE: 'local-adaptive',
} as const;

export type RoutingPolicyKind = typeof ROUTING_POLICY[keyof typeof ROUTING_POLICY];

export const ROUTING_POLICY_LABEL: Record<RoutingPolicyKind, string> = {
  [ROUTING_POLICY.LOCAL_ADAPTIVE]: 'Local Adaptive',
};
