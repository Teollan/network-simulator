export const STACK = {
  TCP_IPV4: 'stack::tcp/ipv4',
  UDP_IPV4: 'stack::udp/ipv4',
  TCP_X25: 'stack::tcp/x25',
  UDP_X25: 'stack::udp/x25',
} as const;

export type StackKind = typeof STACK[keyof typeof STACK];

export const STACK_LABEL: Record<StackKind, string> = {
  [STACK.TCP_IPV4]: 'TCP / IPv4 / Ethernet II',
  [STACK.UDP_IPV4]: 'UDP / IPv4 / Ethernet II',
  [STACK.TCP_X25]: 'TCP / X.25 / LAPB',
  [STACK.UDP_X25]: 'UDP / X.25 / LAPB',
};
