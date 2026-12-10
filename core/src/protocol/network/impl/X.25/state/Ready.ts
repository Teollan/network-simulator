import { CallRequestReceived } from '@netsim/core/protocol/network/impl/X.25/state/CallRequestReceived';
import { CallRequestSent } from '@netsim/core/protocol/network/impl/X.25/state/CallRequestSent';
import { Established } from '@netsim/core/protocol/network/impl/X.25/state/Established';
import {
  X25ChannelState,
  type X25Context,
} from '@netsim/core/protocol/network/impl/X.25/state/X25ChannelState';
import type { X25Channel } from '@netsim/core/protocol/network/impl/X.25/X25Channel';
import type { X25Packet } from '@netsim/core/protocol/network/impl/X.25/X25Packet';

export class Ready extends X25ChannelState {
  constructor(channel: X25Channel) {
    super(channel, 'READY');
  }

  onCallRequestOut({ address, ...packet }: X25Packet): void {
    this.channel.hold(packet);
    this.channel.requestCall(address!);
    this.channel.become(CallRequestSent);
  }

  onDataOut({ address, ...packet }: X25Packet): void {
    this.channel.hold(packet);
    this.channel.requestCall(address!);
    this.channel.become(CallRequestSent);
  }

  onCallRequestIn(packet: X25Packet, ctx: X25Context): void {
    if (!packet.address) {
      throw new Error('[X.25] IncomingCall packet must contain an address block');
    }

    if (ctx.isDte) {
      this.channel.acceptCall(packet);
      this.channel.become(Established);
      this.channel.talk();
    } else {
      this.channel.route(packet);
      this.channel.become(CallRequestReceived);
    }
  }
}
