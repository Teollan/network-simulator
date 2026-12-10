import { Ready } from '@netsim/core/protocol/network/impl/X.25/state/Ready';
import type {
  X25ChannelState,
  X25Context,
} from '@netsim/core/protocol/network/impl/X.25/state/X25ChannelState';
import {
  GFI_MODULO_8,
  PTI,
  X25_HEADER_LENGTH,
  type X25AddressBlock,
  type X25Packet,
} from '@netsim/core/protocol/network/impl/X.25/X25Packet';
import {
  NETWORK_ACTION,
  type NetworkAction,
} from '@netsim/core/protocol/network/NetworkAction';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';

export interface X25ChannelConfig {
  host: StatefulNode;
  peer: StatefulNode;
  lcgn: number;
  lcn: number;
}

export class X25Channel {
  readonly host: StatefulNode;
  readonly peer: StatefulNode;
  readonly lcgn: number;
  readonly lcn: number;

  private state: X25ChannelState;
  private actions: NetworkAction[] = [];
  private pending: X25Packet[] = [];

  constructor(config: X25ChannelConfig) {
    this.host = config.host;
    this.peer = config.peer;
    this.lcgn = config.lcgn;
    this.lcn = config.lcn;
    this.state = new Ready(this);
  }

  onPacketOut(packet: X25Packet): NetworkAction[] {
    switch (packet.pti) {
      case PTI.CALL_REQUEST:
        this.state.onCallRequestOut(packet);
        break;

      case PTI.CALL_ACCEPTED:
        this.state.onCallAcceptedOut(packet);
        break;

      case PTI.DATA:
        this.state.onDataOut(packet);
        break;

      default:
        throw new Error(`Unexpected packet type: ${packet.pti}`);
    }

    return this.drain();
  }

  onPacketIn(packet: X25Packet, ctx: X25Context): NetworkAction[] {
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

  requestCall(address: X25AddressBlock): void {
    this.forward({
      gfi: GFI_MODULO_8,
      lcgn: this.lcgn,
      lcn: this.lcn,
      pti: PTI.CALL_REQUEST,
      address,
      length: X25_HEADER_LENGTH + 3, // address lengths octet and the two 8-bit addresses
    });
  }

  acceptCall(request: X25Packet): void {
    this.forward({
      gfi: GFI_MODULO_8,
      lcgn: request.lcgn,
      lcn: request.lcn,
      pti: PTI.CALL_ACCEPTED,
      length: X25_HEADER_LENGTH,
    });
  }

  route(packet: X25Packet): void {
    this.actions.push({
      kind: NETWORK_ACTION.ROUTE,
      previous: this.peer,
      data: packet,
    });
  }

  hold(packet: X25Packet): void {
    this.pending.push(packet);
  }

  talk(): void {
    const window = this.pending.splice(0); // TODO: implement sliding window

    for (const packet of window) {
      this.forward(packet);
    }
  }

  switch(packet: X25Packet): void {
    this.actions.push({
      kind: NETWORK_ACTION.ROUTE,
      previous: this.peer,
      data: packet,
    });
  }

  terminate(packet: X25Packet): void {
    this.actions.push({
      kind: NETWORK_ACTION.RECEIVE,
      data: packet.data!,
    });
  }

  forward(packet: X25Packet): void {
    this.actions.push({
      kind: NETWORK_ACTION.FORWARD,
      next: this.peer,
      data: {
        ...packet,
        lcgn: this.lcgn,
        lcn: this.lcn,
      },
    });
  }

  private drain(): NetworkAction[] {
    return this.actions.splice(0);
  }
}
