import type { ApplicationMessage } from '@netsim/core/protocol/application/ApplicationData';
import { TCB } from '@netsim/core/protocol/transport/impl/TCP/TCB';
import type { TcpSegment } from '@netsim/core/protocol/transport/impl/TCP/TcpSegment';
import {
  TRANSPORT_ACTION,
  type TransportAction,
} from '@netsim/core/protocol/transport/TransportAction';
import type { TransportProtocol } from '@netsim/core/protocol/transport/TransportProtocol';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';
import { Serial } from '@netsim/core/util/Serial';

export {
  TCP_HEADER_LENGTH,
  type TcpSegment,
} from '@netsim/core/protocol/transport/impl/TCP/TcpSegment';

export interface TcpConfig {
  mss: number; // bytes
  timeout: number; // ms
}

// TODO: add a send window (a fixed number of unacknowledged segments in flight).
// Without one a whole message enters the output queue at once, and the burst makes
// local adaptive routing detour into loops; real TCP caps it with flow and congestion control
export class TCP implements TransportProtocol {
  private readonly config: TcpConfig;
  private readonly timers = new Serial();

  private readonly tcbsByPeer = new Map<StatefulNode, TCB>();
  private readonly tcbsByTimerId = new Map<number, TCB>();

  constructor(config: TcpConfig) {
    this.config = config;
  }

  onSend(message: ApplicationMessage): TransportAction[] {
    const tcb = this.getTcb(message.source, message.destination);

    return this.track(tcb, tcb.send(message));
  }

  onReceive(segment: TcpSegment): TransportAction[] {
    const tcb = this.getTcb(segment.destination, segment.source);

    return this.track(tcb, tcb.receive(segment));
  }

  onTimeout(timerId: number): TransportAction[] {
    const tcb = this.tcbsByTimerId.get(timerId);

    if (!tcb) {
      return [];
    }

    this.tcbsByTimerId.delete(timerId);

    return this.track(tcb, tcb.timeout(timerId));
  }

  private getTcb(host: StatefulNode, peer: StatefulNode): TCB {
    let tcb = this.tcbsByPeer.get(peer);

    if (!tcb) {
      tcb = new TCB(host, peer, {
        ...this.config,
        timers: this.timers,
      });

      this.tcbsByPeer.set(peer, tcb);
    }

    return tcb;
  }

  private track(tcb: TCB, actions: TransportAction[]): TransportAction[] {
    for (const action of actions) {
      switch (action.kind) {
        case TRANSPORT_ACTION.TIMER_START:
          this.tcbsByTimerId.set(action.timerId, tcb);
          break;

        case TRANSPORT_ACTION.TIMER_CANCEL:
          this.tcbsByTimerId.delete(action.timerId);
          break;
      }
    }

    return actions;
  }
}
