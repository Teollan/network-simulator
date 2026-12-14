import {
  X25ChannelState,
  type X25Context,
} from '@netsim/core/protocol/network/impl/X.25/state/X25ChannelState';
import type { X25Channel } from '@netsim/core/protocol/network/impl/X.25/X25Channel';
import type { X25Packet } from '@netsim/core/protocol/network/impl/X.25/X25.packet';

export class Established extends X25ChannelState {
  constructor(channel: X25Channel) {
    super(channel, 'ESTABLISHED');
  }

  onDataIn(packet: X25Packet, ctx: X25Context): void {
    if (ctx.isDte) {
      this.channel.terminate(packet);
    } else {
      this.channel.switch(packet, ctx.length);
    }
  }

  onDataOut(packet: X25Packet, length: number): void {
    this.channel.forward(packet, length);
  }
}
