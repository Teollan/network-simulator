import { Established } from '@netsim/core/protocol/network/impl/X.25/state/Established';
import {
  X25ChannelState,
  type X25Context,
} from '@netsim/core/protocol/network/impl/X.25/state/X25ChannelState';
import type { X25Channel } from '@netsim/core/protocol/network/impl/X.25/X25Channel';
import type { X25Packet } from '@netsim/core/protocol/network/impl/X.25/X25.packet';

export class CallRequestSent extends X25ChannelState {
  constructor(channel: X25Channel) {
    super(channel, 'CALL_REQUEST_SENT');
  }

  onDataOut({ address: _, facilities: __, ...packet }: X25Packet, length: number): void {
    this.channel.hold(packet, length);
  }

  onCallAcceptedIn(packet: X25Packet, ctx: X25Context): void {
    if (ctx.isDte) {
      this.channel.talk();
    } else {
      this.channel.switch(packet, ctx.length);
    }

    this.channel.become(Established);
  }
}
