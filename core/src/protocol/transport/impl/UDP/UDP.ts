import { LAYER } from '@netsim/core/protocol/Layer';
import type {
  Protocol,
  Service,
} from '@netsim/core/protocol/Protocol';
import { UDP_HEADER_LENGTH } from '@netsim/core/protocol/transport/impl/UDP/UDP.constants';
import type {
  UdpLowerBoundary,
  UdpUpperBoundary,
} from '@netsim/core/protocol/transport/impl/UDP/UDP.services';
import { type RelativeSimulationEvent } from '@netsim/core/simulation/events/SimulationEvent';
import {
  makeIndicationEvent,
  makeRequestEvent,
} from '@netsim/core/simulation/events/SimulationEvent.helpers';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';

export interface UdpConfig {
  mtu: number;
}

export class UDP implements Protocol<UdpUpperBoundary, UdpLowerBoundary> {
  readonly id = 'transport::udp';
  readonly layer = LAYER.TRANSPORT;

  above: Protocol<Service, UdpUpperBoundary> | null = null;
  below: Protocol<UdpLowerBoundary, Service> | null = null;

  readonly host: StatefulNode;

  private readonly mtu;

  constructor(host: StatefulNode, config: UdpConfig) {
    this.host = host;
    this.mtu = config.mtu;
  }

  onRequest({ data, context }: UdpUpperBoundary['request']): RelativeSimulationEvent[] {
    if (UDP_HEADER_LENGTH + context.length > this.mtu) {
      throw Error('Message length exceeding MTU!');
    }

    if (!this.below) {
      throw Error('UDP protocol is not connected to a network layer!');
    }

    return [makeRequestEvent(this.below, {
      data: {
        source: context.source,
        destination: context.destination,
        length: UDP_HEADER_LENGTH + context.length,
        data,
      },
      context: {
        ...context,
        length: UDP_HEADER_LENGTH + context.length,
      },
    })];
  }

  onIndication({ data, context }: UdpLowerBoundary['indication']): RelativeSimulationEvent[] {
    if (!this.above) {
      throw Error('UDP protocol is not connected to an application!');
    }

    return [makeIndicationEvent(this.above, {
      data: data.data,
      context,
    })];
  }
}
