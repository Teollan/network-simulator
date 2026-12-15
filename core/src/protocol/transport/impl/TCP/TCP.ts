import { LAYER } from '@netsim/core/protocol/Layer';
import type {
  Protocol,
  Service,
} from '@netsim/core/protocol/Protocol';
import { TCB } from '@netsim/core/protocol/transport/impl/TCP/TCB';
import type {
  TcpLowerBoundary,
  TcpUpperBoundary,
} from '@netsim/core/protocol/transport/impl/TCP/TCP.services';
import {
  type RelativeSimulationEvent,
  SIMULATION_EVENT,
} from '@netsim/core/simulation/events/SimulationEvent';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';
import { Serial } from '@netsim/core/util/Serial';

export interface TcpConfig {
  mss: number; // bytes
  timeout: number; // ms
}

// TODO: add a send window (a fixed number of unacknowledged segments in flight).
// Without one a whole message enters the output queue at once, and the burst makes
// local adaptive routing detour into loops; real TCP caps it with flow and congestion control
export class TCP implements Protocol<TcpUpperBoundary, TcpLowerBoundary> {
  readonly id = 'transport::tcp';
  readonly layer = LAYER.TRANSPORT;

  above: Protocol<Service, TcpUpperBoundary> | null = null;
  below: Protocol<TcpLowerBoundary, Service> | null = null;

  readonly host: StatefulNode;

  private readonly config: TcpConfig;
  private readonly timers = new Serial();

  private readonly tcbsByPeer = new Map<StatefulNode, TCB>();
  private readonly tcbsByTimerId = new Map<number, TCB>();

  constructor(host: StatefulNode, config: TcpConfig) {
    this.host = host;
    this.config = config;
  }

  onRequest({ data, context }: TcpUpperBoundary['request']): RelativeSimulationEvent[] {
    const tcb = this.getTcb(context.source, context.destination);

    return this.track(tcb, tcb.send({
      source: context.source,
      destination: context.destination,
      data,
    }));
  }

  onIndication({ data, context }: TcpLowerBoundary['indication']): RelativeSimulationEvent[] {
    const tcb = this.getTcb(data.destination, data.source);

    return this.track(tcb, tcb.receive(data, context));
  }

  onTimer(timerId: number): RelativeSimulationEvent[] {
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
      tcb = new TCB(this, host, peer, {
        ...this.config,
        timers: this.timers,
      });

      this.tcbsByPeer.set(peer, tcb);
    }

    return tcb;
  }

  private track(tcb: TCB, events: RelativeSimulationEvent[]): RelativeSimulationEvent[] {
    for (const event of events) {
      switch (event.kind) {
        case SIMULATION_EVENT.TIMER:
          this.tcbsByTimerId.set(event.data.timerId, tcb);
          break;

        case SIMULATION_EVENT.TIMER_CANCEL:
          this.tcbsByTimerId.delete(event.data.timerId);
          break;
      }
    }

    return events;
  }
}
