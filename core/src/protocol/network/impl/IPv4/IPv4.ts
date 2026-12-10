import type { IPv4Packet } from '@netsim/core/protocol/network/impl/IPv4/IPv4Packet';
import {
  NETWORK_ACTION,
  type NetworkAction,
} from '@netsim/core/protocol/network/NetworkAction';
import type {
  NetworkProtocol,
  NetworkReceptionContext,
  NetworkRoutingContext,
} from '@netsim/core/protocol/network/NetworkProtocol';
import type { TransportData } from '@netsim/core/protocol/transport/TransportData';
import type { RoutingPolicy } from '@netsim/core/routing/RoutingPolicy';
import { PACKET_DROP_REASON } from '@netsim/core/simulation/events/SimulationEvent';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';
import { Serial } from '@netsim/core/util/Serial';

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

  onRoute(packet: IPv4Packet, ctx: NetworkRoutingContext): NetworkAction[] {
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

  onReceive(packet: IPv4Packet, ctx: NetworkReceptionContext): NetworkAction[] {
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

  private encapsulate(data: TransportData): IPv4Packet {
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
