import { Established } from '@netsim/core/protocol/network/impl/X.25/state/Established';
import { X25ChannelState } from '@netsim/core/protocol/network/impl/X.25/state/X25ChannelState';
import type { X25Channel } from '@netsim/core/protocol/network/impl/X.25/X25Channel';
import type { X25Packet } from '@netsim/core/protocol/network/impl/X.25/X25Packet';

export class CallRequestReceived extends X25ChannelState {
  constructor(channel: X25Channel) {
    super(channel, 'CALL_REQUEST_RECEIVED');
  }

  onCallAcceptedOut(packet: X25Packet): void {
    this.channel.forward(packet);
    this.channel.become(Established);
  }
}
