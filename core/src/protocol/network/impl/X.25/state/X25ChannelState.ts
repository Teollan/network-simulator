import type { X25Channel } from '@netsim/core/protocol/network/impl/X.25/X25Channel';
import type { X25Packet } from '@netsim/core/protocol/network/impl/X.25/X25.packet';

export interface X25Context {
  isDte: boolean;
  length: number; // bytes, the whole packet's
}

export abstract class X25ChannelState {
  readonly name: string;
  readonly channel: X25Channel;

  constructor(channel: X25Channel, name: string) {
    this.channel = channel;
    this.name = name;
  }

  onCallRequestOut(_: X25Packet, __: number): void {
    // ignored
  }

  onCallRequestIn(_: X25Packet, __: X25Context): void {
    // ignored
  }

  onCallAcceptedOut(_: X25Packet, __: number): void {
    // ignored
  }

  onCallAcceptedIn(_: X25Packet, __: X25Context): void {
    // ignored
  }

  onDataOut(_: X25Packet, __: number): void {
    // ignored
  }

  onDataIn(_: X25Packet, __: X25Context): void {
    // ignored
  }
}
