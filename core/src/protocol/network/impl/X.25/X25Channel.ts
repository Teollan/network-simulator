import { Ready } from '@netsim/core/protocol/network/impl/X.25/state/Ready';
import type {
  X25ChannelState,
  X25Context,
} from '@netsim/core/protocol/network/impl/X.25/state/X25ChannelState';
import type { X25 } from '@netsim/core/protocol/network/impl/X.25/X25';
import {
  GFI_MODULO_8,
  PTI,
  X25_HEADER_LENGTH,
} from '@netsim/core/protocol/network/impl/X.25/X25.constants';
import type {
  X25AddressBlock,
  X25Facilities,
  X25Packet,
} from '@netsim/core/protocol/network/impl/X.25/X25.packet';
import type { RelativeSimulationEvent } from '@netsim/core/simulation/events/SimulationEvent';
import {
  makeIndicationEvent,
  makeRequestEvent,
} from '@netsim/core/simulation/events/SimulationEvent.helpers';
import { ROUTING_DELAY } from '@netsim/core/simulation/simulation.constants';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';

export interface X25ChannelConfig {
  x25: X25; // the owner: packets go to its neighbors, calls and switching go through its tables
  host: StatefulNode;
  peer: StatefulNode;
  lcgn: number;
  lcn: number;
}

export class X25Channel {
  private readonly x25: X25;
  readonly host: StatefulNode;
  readonly peer: StatefulNode;
  readonly lcgn: number;
  readonly lcn: number;

  private state: X25ChannelState;
  private events: RelativeSimulationEvent[] = [];
  private pending: { packet: X25Packet;
    length: number }[] = [];

  constructor(config: X25ChannelConfig) {
    this.x25 = config.x25;
    this.host = config.host;
    this.peer = config.peer;
    this.lcgn = config.lcgn;
    this.lcn = config.lcn;
    this.state = new Ready(this);
  }

  // length: the whole packet's, in bytes; X.25 has no length field, so it travels next to the packet
  onPacketOut(packet: X25Packet, length: number): RelativeSimulationEvent[] {
    switch (packet.pti) {
      case PTI.CALL_REQUEST:
        this.state.onCallRequestOut(packet, length);
        break;

      case PTI.CALL_ACCEPTED:
        this.state.onCallAcceptedOut(packet, length);
        break;

      case PTI.DATA:
        this.state.onDataOut(packet, length);
        break;

      default:
        throw new Error(`Unexpected packet type: ${packet.pti}`);
    }

    return this.drain();
  }

  onPacketIn(packet: X25Packet, ctx: X25Context): RelativeSimulationEvent[] {
    switch (packet.pti) {
      case PTI.CALL_REQUEST:
        this.state.onCallRequestIn(packet, ctx);
        break;

      case PTI.CALL_ACCEPTED:
        this.state.onCallAcceptedIn(packet, ctx);
        break;

      case PTI.DATA:
        this.state.onDataIn(packet, ctx);
        break;

      default:
        throw new Error(`Unexpected packet type: ${packet.pti}`);
    }

    return this.drain();
  }

  become(State: new (self: X25Channel) => X25ChannelState): void {
    this.state = new State(this);
  }

  requestCall(address: X25AddressBlock, facilities: X25Facilities): void {
    this.forward({
      gfi: GFI_MODULO_8,
      lcgn: this.lcgn,
      lcn: this.lcn,
      pti: PTI.CALL_REQUEST,
      address,
      facilities,
    }, X25_HEADER_LENGTH
      + 3 // address lengths octet and the two 8-bit addresses
      + 1 + facilities.transit.length); // facilities length octet and one octet per node
  }

  acceptCall(request: X25Packet): void {
    this.forward({
      gfi: GFI_MODULO_8,
      lcgn: request.lcgn,
      lcn: request.lcn,
      pti: PTI.CALL_ACCEPTED,
    }, X25_HEADER_LENGTH);
  }

  route(packet: X25Packet, length: number): void {
    this.events.push(...this.x25.routeCallRequest(this, packet, length));
  }

  hold(packet: X25Packet, length: number): void {
    this.pending.push({
      packet,
      length,
    });
  }

  talk(): void {
    const window = this.pending.splice(0); // TODO: implement sliding window

    for (const { packet, length } of window) {
      this.forward(packet, length);
    }
  }

  switch(packet: X25Packet, length: number): void {
    this.events.push(...this.x25.switchPacket(this, packet, length));
  }

  terminate(packet: X25Packet): void {
    this.events.push(this.indicateAbove(packet.data));
  }

  forward(packet: X25Packet, length: number): void {
    this.events.push(this.requestBelow({
      ...packet,
      lcgn: this.lcgn,
      lcn: this.lcn,
    }, length));
  }

  private requestBelow(packet: X25Packet, length: number): RelativeSimulationEvent {
    if (!this.x25.below) {
      throw Error('X.25 protocol is not connected to a data link layer!');
    }

    return makeRequestEvent(this.x25.below, {
      data: packet,
      context: {
        next: this.peer,
        length,
      },
    }, ROUTING_DELAY);
  }

  private indicateAbove(data: unknown): RelativeSimulationEvent {
    if (!this.x25.above) {
      throw Error('X.25 protocol is not connected to a transport layer!');
    }

    return makeIndicationEvent(this.x25.above, {
      data,
      context: { previous: this.peer },
    });
  }

  private drain(): RelativeSimulationEvent[] {
    return this.events.splice(0);
  }
}
