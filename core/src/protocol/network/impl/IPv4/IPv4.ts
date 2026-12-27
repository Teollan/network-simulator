import { LAYER } from '@netsim/core/protocol/Layer';
import { IPV4_HEADER_LENGTH } from '@netsim/core/protocol/network/impl/IPv4/IPv4.constants';
import type { IPv4Packet } from '@netsim/core/protocol/network/impl/IPv4/IPv4.packet';
import type {
  IPv4LowerBoundary,
  IPv4UpperBoundary,
} from '@netsim/core/protocol/network/impl/IPv4/IPv4.services';
import type {
  Protocol,
  Service,
} from '@netsim/core/protocol/Protocol';
import type {
  RoutingPolicy,
  RoutingTable,
} from '@netsim/core/routing/RoutingPolicy';
import {
  PACKET_DROP_REASON,
  type RelativeSimulationEvent,
} from '@netsim/core/simulation/events/SimulationEvent';
import {
  makeDropEvent,
  makeIndicationEvent,
  makeRequestEvent,
} from '@netsim/core/simulation/events/SimulationEvent.helpers';
import { ROUTING_DELAY } from '@netsim/core/simulation/simulation.constants';
import type { StatefulNetwork } from '@netsim/core/simulation/state/StatefulNetwork';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';
import { Serial } from '@netsim/core/util/Serial';

export interface IPv4Config {
  ttl: number; // hops
  routing: RoutingPolicy;
  topology: StatefulNetwork;
}

export class IPv4 implements Protocol<IPv4UpperBoundary, IPv4LowerBoundary> {
  readonly id = 'network::ipv4';
  readonly layer = LAYER.NETWORK;
  readonly host: StatefulNode;

  above: Protocol<Service, IPv4UpperBoundary> | null = null;
  below: Protocol<IPv4LowerBoundary, Service> | null = null;

  private readonly serial = new Serial();

  private readonly ttl: number;
  private readonly routing: RoutingPolicy;
  private readonly topology: StatefulNetwork;

  private routingTable: RoutingTable = new Map();

  constructor(host: StatefulNode, config: IPv4Config) {
    this.host = host;
    this.ttl = config.ttl;
    this.routing = config.routing;
    this.topology = config.topology;
  }

  onRequest({ data, context }: IPv4UpperBoundary['request']): RelativeSimulationEvent[] {
    if (!this.above) {
      throw Error('IPv4 protocol is not connected to a transport layer!');
    }

    return this.route({
      id: this.serial.next(),
      source: context.source,
      destination: context.destination,
      ttl: this.ttl,
      length: IPV4_HEADER_LENGTH + context.length,
      protocol: this.above.id,
      data,
    }, null);
  }

  onIndication({ data: packet, context }: IPv4LowerBoundary['indication']): RelativeSimulationEvent[] {
    if (packet.destination === this.host) {
      if (!this.above) {
        throw Error('IPv4 protocol is not connected to a transport layer!');
      }

      return [makeIndicationEvent(this.above, {
        data: packet.data,
        context,
      })];
    }

    const ttl = packet.ttl - 1;

    if (ttl <= 0) {
      return [makeDropEvent(this, packet, PACKET_DROP_REASON.HOP_LIMIT)];
    }

    return this.route({
      ...packet,
      ttl,
    }, context.previous);
  }

  loadRoutingTable(table: RoutingTable) {
    this.routingTable = table;
  }

  getRoutingTable(): RoutingTable {
    return this.routingTable;
  }

  private route(packet: IPv4Packet, previous: StatefulNode | null): RelativeSimulationEvent[] {
    const nextHops = this.routing.route({
      topology: this.topology,
      host: this.host,
      previous,
      destination: packet.destination,
      table: this.routingTable,
    });

    if (nextHops.length === 0) {
      return [makeDropEvent(this, packet, PACKET_DROP_REASON.NO_ROUTE)];
    }

    const { below } = this;

    if (!below) {
      throw Error('IPv4 protocol is not connected to a data link layer!');
    }

    return nextHops.map((next) => makeRequestEvent(below, {
      data: packet,
      context: {
        next,
        length: packet.length,
      },
    }, ROUTING_DELAY));
  }
}
