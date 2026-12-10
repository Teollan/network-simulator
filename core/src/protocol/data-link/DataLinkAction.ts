import type { NetworkData } from '@netsim/core/protocol/network/NetworkData';
import type { PacketDropReason } from '@netsim/core/simulation/events/SimulationEvent';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';
import type { DataLinkData } from '@netsim/core/protocol/data-link/DataLinkData';

export const DATA_LINK_ACTION = {
  PUMP: 'data_link::pump',
  TRANSMIT: 'data_link::transmit',
  RECEIVE: 'data_link::receive',
  DROP: 'data_link::drop',
} as const;

export type DataLinkActionKind = typeof DATA_LINK_ACTION[keyof typeof DATA_LINK_ACTION];

export type DataLinkActionData<K extends DataLinkActionKind> = {
  [DATA_LINK_ACTION.PUMP]: {
    peer: StatefulNode;
    listenBeforeTalk: boolean;
  };

  [DATA_LINK_ACTION.TRANSMIT]: {
    frame: DataLinkData;
    delay: number;
  };

  [DATA_LINK_ACTION.RECEIVE]: {
    previous: StatefulNode;
    data: NetworkData;
  };

  [DATA_LINK_ACTION.DROP]: {
    data: NetworkData;
    reason: PacketDropReason;
  };
}[K];

export type DataLinkAction<K extends DataLinkActionKind = DataLinkActionKind> = {
  [P in K]: { kind: P } & DataLinkActionData<P>;
}[K];
