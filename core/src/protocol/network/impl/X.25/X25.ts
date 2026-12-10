import { X25Channel } from '@netsim/core/protocol/network/impl/X.25/X25Channel';
import {
  GFI_MODULO_8,
  PTI,
  X25_HEADER_LENGTH,
  type X25Packet,
} from '@netsim/core/protocol/network/impl/X.25/X25Packet';
import {
  NETWORK_ACTION,
  type NetworkAction,
} from '@netsim/core/protocol/network/NetworkAction';
import type {
  NetworkProtocol,
  NetworkReceptionContext,
  NetworkRoutingContext,
  NetworkSendContext,
} from '@netsim/core/protocol/network/NetworkProtocol';
import type { TransportData } from '@netsim/core/protocol/transport/TransportData';
import type { RoutingPolicy } from '@netsim/core/routing/RoutingPolicy';
import { PACKET_DROP_REASON } from '@netsim/core/simulation/events/SimulationEvent';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';

export interface X25Config {
  routing: RoutingPolicy;
}

// Logical channels are numbered by LCGN and LCN together, 12 bits; channel 0 is reserved (Annex A)
const MAX_CHANNEL = 0xFFF;

// X.25 packet layer (ITU-T X.25 (10/96)). Workstation links are DTE/DCE access interfaces; router-to-router links
// run the same procedures as equal peers, with a fixed tie-break (lower node id takes channels from the top)
// standing in for the DTE/DCE roles, as X.75 does between networks
//
// TODO: add circuit teardown (Clear Request / Clear Confirmation, removing the circuit-table entries on every node).
// Not needed for the assignment: a virtual call is set up on first use and kept open for the rest of the run
export class X25 implements NetworkProtocol {
  private readonly host: StatefulNode;
  private readonly routing: RoutingPolicy;

  private channels = new Map<string, X25Channel>(); // by peerId + LCI
  private circuits = new Map<X25Channel, X25Channel>();
  private calls = new Map<number, X25Channel>(); // by destinationId

  constructor(host: StatefulNode, config: X25Config) {
    this.host = host;
    this.routing = config.routing;
  }

  onSend(data: TransportData, ctx: NetworkSendContext): NetworkAction[] {
    const egress = this.ensureCallChannel(data, ctx);

    // TODO: add packet split
    const packet: X25Packet = {
      gfi: GFI_MODULO_8,
      lcgn: egress?.lcgn ?? 0x0,
      lcn: egress?.lcn ?? 0x00,
      pti: PTI.DATA,
      address: {
        called: data.destination.id,
        calling: this.host.id,
      },
      length: X25_HEADER_LENGTH + data.length,
      data,
    };

    if (!egress) {
      return [{
        kind: NETWORK_ACTION.DROP,
        data: packet,
        reason: PACKET_DROP_REASON.NO_ROUTE,
      }];
    }

    return egress.onPacketOut(packet);
  }

  onRoute(packet: X25Packet, ctx: NetworkRoutingContext): NetworkAction[] {
    if (packet.pti === PTI.CALL_REQUEST) {
      return this.onRouteCallRequest(packet, ctx);
    } else {
      return this.onSwitchPacket(packet, ctx);
    }
  }

  onReceive(packet: X25Packet, ctx: NetworkReceptionContext): NetworkAction[] {
    const ingress = this.ensureIngressChannel(packet, ctx.previous);

    const isDte = this.isDteFor(packet, ingress);

    // an accepted call is full duplex: answer the caller over it instead of calling back,
    // unless this host already has its own call to the caller
    if (isDte && packet.pti === PTI.CALL_REQUEST && !this.calls.has(packet.address!.calling)) {
      this.calls.set(packet.address!.calling, ingress);
    }

    return ingress.onPacketIn(packet, { isDte });
  }

  private onRouteCallRequest(packet: X25Packet, ctx: NetworkRoutingContext): NetworkAction[] {
    if (ctx.previous) {
      return this.routeCallRequestAsDce(packet, ctx);
    } else {
      // the caller's channel is routed in onSend, so only switched Call Requests get here
      throw new Error('[X.25] Call request routing attempted at DTE');
    }
  }

  private onSwitchPacket(packet: X25Packet, ctx: NetworkRoutingContext): NetworkAction[] {
    if (ctx.previous) {
      return this.switchPacketAsDce(packet, ctx.previous);
    } else {
      throw new Error('[X.25] Packet switch attempted at DTE');
    }
  }

  private switchPacketAsDce(packet: X25Packet, previous: StatefulNode): NetworkAction[] {
    const ingress = this.ensureIngressChannel(packet, previous);
    const egress = this.circuits.get(ingress);

    if (!egress) {
      throw new Error('[X.25] VC is broken!');
    }

    return egress.onPacketOut(packet);
  }

  private routeCallRequestAsDce(
    packet: X25Packet,
    ctx: NetworkRoutingContext,
  ) {
    const previous = ctx.previous!;
    const destination = ctx.topology.getNode(packet.address!.called);

    const ingress = this.ensureIngressChannel(packet, previous);

    const next = this.routing.route({
      host: this.host,
      previous: ctx.previous!,
      destination,
      topology: ctx.topology,
    }).at(0);

    if (!next) {
      return [{
        kind: NETWORK_ACTION.DROP,
        data: packet,
        reason: PACKET_DROP_REASON.NO_ROUTE,
      }];
    }

    const egress = this.openChannel(next);

    this.channels.set(`${previous.id}/${ingress.lcgn}:${ingress.lcn}`, ingress);
    this.circuits.set(ingress, egress);
    this.circuits.set(egress, ingress);

    return egress.onPacketOut(packet);
  }

  private ensureCallChannel(data: TransportData, ctx: NetworkSendContext): X25Channel | null {
    const { destination } = data;

    if (this.calls.has(destination.id)) {
      return this.calls.get(destination.id)!;
    }

    const next = this.routing.route({
      host: this.host,
      previous: null,
      destination,
      topology: ctx.topology,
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
        host: this.host,
        peer: previous,
        lcgn: packet.lcgn,
        lcn: packet.lcn,
      });

      this.channels.set(key, ingress);
    }

    return ingress;
  }

  private isDteFor(packet: X25Packet, ingress: X25Channel): boolean {
    if (packet.pti === PTI.CALL_REQUEST) {
      return packet.address?.called === this.host.id;
    } else {
      return !this.circuits.has(ingress);
    }
  }
}
