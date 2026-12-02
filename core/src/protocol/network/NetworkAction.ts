import type { NetworkData } from '@km/core/protocol/network/NetworkData';
import type { TransportData } from '@km/core/protocol/transport/TransportData';
import type { PacketDropReason } from '@km/core/simulation/events/SimulationEvent';
import type { StatefulNode } from '@km/core/simulation/state/StatefulNode';

export const NETWORK_ACTION = {
  ROUTE: 'network::route',
  FORWARD: 'network::forward',
  DROP: 'network::drop',
  RECEIVE: 'network::receive',
} as const;

export type NetworkActionKind = typeof NETWORK_ACTION[keyof typeof NETWORK_ACTION];

export type NetworkActionData<K extends NetworkActionKind> = {
  [NETWORK_ACTION.FORWARD]: {
    next: StatefulNode;
    data: NetworkData;
  };

  [NETWORK_ACTION.ROUTE]: {
    previous: StatefulNode | null;
    data: NetworkData;
  }

  [NETWORK_ACTION.RECEIVE]: {
    data: TransportData;
  };

  [NETWORK_ACTION.DROP]: {
    data: NetworkData;
    reason: PacketDropReason;
  };
}[K];

export type NetworkAction<K extends NetworkActionKind = NetworkActionKind> = {
  [P in K]: { kind: P } & NetworkActionData<P>;
}[K];

