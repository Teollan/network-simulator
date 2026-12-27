import { LAYER } from '@netsim/core/protocol/Layer';
import {
  GFI_MODULO_8,
  MAX_CHANNEL,
  PTI,
  X25_HEADER_LENGTH,
} from '@netsim/core/protocol/network/impl/X.25/X25.constants';
import type { X25Packet } from '@netsim/core/protocol/network/impl/X.25/X25.packet';
import type {
  X25LowerBoundary,
  X25UpperBoundary,
} from '@netsim/core/protocol/network/impl/X.25/X25.services';
import { X25Channel } from '@netsim/core/protocol/network/impl/X.25/X25Channel';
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
import { makeDropEvent } from '@netsim/core/simulation/events/SimulationEvent.helpers';
import type { StatefulNetwork } from '@netsim/core/simulation/state/StatefulNetwork';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';

export interface X25Config {
  routing: RoutingPolicy;
  topology: StatefulNetwork;
}

// X.25 packet layer (ITU-T X.25 (10/96)). Workstation links are DTE/DCE access interfaces; router-to-router links
// run the same procedures as equal peers, with a fixed tie-break (lower node id takes channels from the top)
// standing in for the DTE/DCE roles, as X.75 does between networks
//
// TODO: add call clearing (Clear Request / Clear Confirmation, removing the circuit-table entries on every node).
// A virtual call is set up on first use and kept open for the rest of the run, so it is not needed to tear calls
// down, but without it a call that runs into a dead end is lost for good: the caller holds its data forever and every
// node on the way keeps a dead channel. Clearing one hop back would let the previous node try its next best
// neighbor instead (crankback), which adaptive routing needs, since it detours around queues into dead ends
export class X25 implements Protocol<X25UpperBoundary, X25LowerBoundary> {
  readonly id = 'network::x25';
  readonly layer = LAYER.NETWORK;
  readonly host: StatefulNode;

  above: Protocol<Service, X25UpperBoundary> | null = null;
  below: Protocol<X25LowerBoundary, Service> | null = null;

  private readonly routing: RoutingPolicy;
  private readonly topology: StatefulNetwork;

  private routingTable: RoutingTable = new Map();
  private channels = new Map<string, X25Channel>(); // by peerId + LCI
  private circuits = new Map<X25Channel, X25Channel>();
  private calls = new Map<number, X25Channel>(); // by destinationId

  constructor(host: StatefulNode, config: X25Config) {
    this.host = host;
    this.routing = config.routing;
    this.topology = config.topology;
  }

  onRequest({ data, context }: X25UpperBoundary['request']): RelativeSimulationEvent[] {
    const egress = this.ensureCallChannel(context.destination);

    // TODO: add packet split
    const packet: X25Packet = {
      gfi: GFI_MODULO_8,
      lcgn: egress?.lcgn ?? 0x0,
      lcn: egress?.lcn ?? 0x00,
      pti: PTI.DATA,
      address: {
        called: context.destination.id,
        calling: this.host.id,
      },
      // the call it places, if any, starts here
      facilities: { transit: [this.host.id] },
      data,
    };

    if (!egress) {
      return [makeDropEvent(this, packet, PACKET_DROP_REASON.NO_ROUTE)];
    }

    return egress.onPacketOut(packet, X25_HEADER_LENGTH + context.length);
  }

  onIndication({ data: packet, context }: X25LowerBoundary['indication']): RelativeSimulationEvent[] {
    if (packet.pti === PTI.CALL_REQUEST && this.isLooping(packet)) {
      return [makeDropEvent(this, packet, PACKET_DROP_REASON.LOOP)];
    }

    const ingress = this.ensureIngressChannel(packet, context.previous);

    const isDte = this.isDteFor(packet, ingress);

    // an accepted call is full duplex: answer the caller over it instead of calling back,
    // unless this host already has its own call to the caller
    if (isDte && packet.pti === PTI.CALL_REQUEST && !this.calls.has(packet.address!.calling)) {
      this.calls.set(packet.address!.calling, ingress);
    }

    return ingress.onPacketIn(packet, {
      isDte,
      length: context.length,
    });
  }

  loadRoutingTable(table: RoutingTable) {
    this.routingTable = table;
  }

  getRoutingTable(): RoutingTable {
    return this.routingTable;
  }

  routeCallRequest(ingress: X25Channel, packet: X25Packet, length: number): RelativeSimulationEvent[] {
    const destination = this.topology.getNode(packet.address!.called);
    const transit = packet.facilities!.transit;

    const next = this.routing.route({
      host: this.host,
      previous: ingress.peer,
      destination,
      table: this.routingTable,
      topology: this.topology,
      exclude: transit.map((id) => this.topology.getNode(id)),
    }).at(0);

    if (!next) {
      // TODO: clear the call back to the previous node for it to try another neighbor, see the class TODO
      return [makeDropEvent(this, packet, PACKET_DROP_REASON.NO_ROUTE)];
    }

    const egress = this.openChannel(next);

    this.circuits.set(ingress, egress);
    this.circuits.set(egress, ingress);

    return egress.onPacketOut({
      ...packet,
      facilities: { transit: [...transit, this.host.id] },
    }, length);
  }

  switchPacket(ingress: X25Channel, packet: X25Packet, length: number): RelativeSimulationEvent[] {
    const egress = this.circuits.get(ingress);

    if (!egress) {
      throw new Error('[X.25] VC is broken!');
    }

    return egress.onPacketOut(packet, length);
  }

  private ensureCallChannel(destination: StatefulNode): X25Channel | null {
    if (this.calls.has(destination.id)) {
      return this.calls.get(destination.id)!;
    }

    const next = this.routing.route({
      host: this.host,
      previous: null,
      destination,
      table: this.routingTable,
      topology: this.topology,
    }).at(0); // No multicast

    if (!next) {
      return null;
    }

    const channel = this.openChannel(next);

    this.calls.set(destination.id, channel);

    return channel;
  }

  // Both ends of a link pick channels for the calls they start, so they draw from opposite ends of the range,
  // the DTE side from the top and the DCE side from the bottom (§4.1.2 Note 3, §4.1.3). Between equal peers
  // the lower node id plays the DTE side, so two calls started at once never take the same channel
  private openChannel(peer: StatefulNode): X25Channel {
    const takesHighest = this.host.id < peer.id;

    for (let offset = 0; offset < MAX_CHANNEL; offset++) {
      const number = takesHighest ? MAX_CHANNEL - offset : 1 + offset;
      const lcgn = number >> 8;
      const lcn = number & 0xFF;
      const key = `${peer.id}/${lcgn}:${lcn}`;

      if (!this.channels.has(key)) {
        const channel = new X25Channel({
          x25: this,
          host: this.host,
          peer,
          lcgn,
          lcn,
        });

        this.channels.set(key, channel);

        return channel;
      }
    }

    throw new Error(`[X.25] No free logical channel on the link to [${peer.id}]`);
  }

  private ensureIngressChannel(packet: X25Packet, previous: StatefulNode): X25Channel {
    const key = `${previous.id}/${packet.lcgn}:${packet.lcn}`;
    let ingress = this.channels.get(key);

    if (!ingress) {
      ingress = new X25Channel({
        x25: this,
        host: this.host,
        peer: previous,
        lcgn: packet.lcgn,
        lcn: packet.lcn,
      });

      this.channels.set(key, ingress);
    }

    return ingress;
  }

  private isLooping({ address, facilities }: X25Packet): boolean {
    const isHostCalling = address!.calling === this.host.id;
    const isHostCalled = address!.called === this.host.id;

    // if a call has reached its called address it is always consumed
    if (isHostCalled) {
      return false;
    }

    // if a call has reached its calling address it is looping
    if (isHostCalling) {
      return true;
    }

    // routing keeps a call away from the nodes it went through, so this only catches a policy that does not
    return facilities!.transit.includes(this.host.id);
  }

  private isDteFor(packet: X25Packet, ingress: X25Channel): boolean {
    if (packet.pti === PTI.CALL_REQUEST) {
      return packet.address?.called === this.host.id;
    } else {
      return !this.circuits.has(ingress);
    }
  }
}
