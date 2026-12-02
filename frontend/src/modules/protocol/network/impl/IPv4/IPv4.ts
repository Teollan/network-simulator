import {
  NETWORK_ACTION,
  type NetworkAction,
} from '@/modules/protocol/network/NetworkAction';
import type { NetworkData } from '@/modules/protocol/network/NetworkData';
import type {
  NetworkProtocol,
  NetworkReceptionContext,
  NetworkRoutingContext,
} from '@/modules/protocol/network/NetworkProtocol';
import type { TransportData } from '@/modules/protocol/transport/TransportData';
import type { RoutingPolicy } from '@/modules/routing/RoutingPolicy';
import { PACKET_DROP_REASON } from '@/modules/simulation/events/SimulationEvent';
import type { StatefulNode } from '@/modules/simulation/state/StatefulNode';
import { Serial } from '@/modules/util/Serial';

export const IPV4_HEADER_LENGTH = 20; // bytes, without options

export interface IPv4Config {
  ttl: number; // hops
  routing: RoutingPolicy;
}

export class IPv4 implements NetworkProtocol {
  private readonly serial = new Serial();

  private readonly host: StatefulNode;
  private readonly ttl: number;
  private readonly routing: RoutingPolicy;

  constructor(host: StatefulNode, config: IPv4Config) {
    this.host = host;
    this.ttl = config.ttl;
    this.routing = config.routing;
  }

  onSend(data: TransportData): NetworkAction[] {
    const packet = this.encapsulate(data);

    return [{
      kind: NETWORK_ACTION.ROUTE,
      previous: null,
      data: packet,
    }];
  }

  onRoute(packet: NetworkData, ctx: NetworkRoutingContext): NetworkAction[] {
    const destinations: StatefulNode[] = this.routing.route({
      ...ctx,
      host: this.host,
      destination: packet.destination,
    });

    if (destinations.length === 0) {
      return [{
        kind: NETWORK_ACTION.DROP,
        data: packet,
        reason: PACKET_DROP_REASON.NO_ROUTE,
      }];
    }

    return destinations.map((destination) => ({
      kind: NETWORK_ACTION.FORWARD,
      data: packet,
      next: destination,
    }));
  }

  onReceive(packet: NetworkData, ctx: NetworkReceptionContext): NetworkAction[] {
    if (packet.destination === this.host) {
      return [{
        kind: NETWORK_ACTION.RECEIVE,
        data: packet.data,
      }];
    }

    const ttl = packet.ttl - 1;

    if (ttl <= 0) {
      return [{
        kind: NETWORK_ACTION.DROP,
        data: packet,
        reason: PACKET_DROP_REASON.HOP_LIMIT,
      }];
    }

    return [{
      kind: NETWORK_ACTION.ROUTE,
      previous: ctx.previous,
      data: {
        ...packet,
        ttl,
      },
    }];
  }

  private encapsulate(data: TransportData): NetworkData {
    return {
      id: this.serial.next(),
      source: data.source,
      destination: data.destination,
      ttl: this.ttl,
      length: IPV4_HEADER_LENGTH + data.length,
      protocol: data.protocol,
      data,
    };
  }
}
