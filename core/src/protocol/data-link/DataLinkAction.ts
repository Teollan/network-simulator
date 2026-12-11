import type { NetworkData } from '@netsim/core/protocol/network/NetworkData';
import type { PacketDropReason } from '@netsim/core/simulation/events/SimulationEvent';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';
import type { DataLinkData } from '@netsim/core/protocol/data-link/DataLinkData';

export const DATA_LINK_ACTION = {
  PUMP: 'data_link::pump',
  TRANSMIT: 'data_link::transmit',
  RECEIVE: 'data_link::receive',
  DROP: 'data_link::drop',
  TIMER_START: 'data_link::timer_start',
  TIMER_CANCEL: 'data_link::timer_cancel',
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

  // Timers name the node that runs them: on a half-duplex handover one end builds the other end's frame,
  // which may start the other end's timer
  [DATA_LINK_ACTION.TIMER_START]: {
    host: StatefulNode;
    timerId: number;
    time: number;
  };

  [DATA_LINK_ACTION.TIMER_CANCEL]: {
    host: StatefulNode;
    timerId: number;
  };
}[K];

export type DataLinkAction<K extends DataLinkActionKind = DataLinkActionKind> = {
  [P in K]: { kind: P } & DataLinkActionData<P>;
}[K];
