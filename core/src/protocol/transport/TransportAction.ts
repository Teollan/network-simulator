import type { ApplicationData } from '@netsim/core/protocol/application/impl/SimulationApplicationProtocol/SimulationApplicationProtocol.data';
import type { TransportData } from '@netsim/core/protocol/transport/TransportData';

export const TRANSPORT_ACTION = {
  SEND: 'transport::send',
  RECEIVE: 'transport::receive',
  TIMER_START: 'transport::timer_start',
  TIMER_CANCEL: 'transport::timer_cancel',
} as const;

export type TransportActionKind = typeof TRANSPORT_ACTION[keyof typeof TRANSPORT_ACTION];

export type TransportActionData<K extends TransportActionKind> = {
  [TRANSPORT_ACTION.SEND]: {
    data: TransportData;
  };

  [TRANSPORT_ACTION.RECEIVE]: {
    data: ApplicationData;
  }

  [TRANSPORT_ACTION.TIMER_START]: {
    timerId: number;
    time: number;
  },

  [TRANSPORT_ACTION.TIMER_CANCEL]: {
    timerId: number;
  }
}[K];

export type TransportAction<K extends TransportActionKind = TransportActionKind> = {
  [P in K]: { kind: P } & TransportActionData<P>;
}[K];

