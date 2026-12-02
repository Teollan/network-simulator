import type {
  ApplicationData,
  ApplicationMessage,
} from '@/modules/protocol/application/ApplicationData';
import {
  TRANSPORT_ACTION,
  type TransportAction,
} from '@/modules/protocol/transport/TransportAction';
import { TRANSPORT_PROTOCOL } from '@/modules/protocol/transport/TransportData';
import type { TransportProtocol } from '@/modules/protocol/transport/TransportProtocol';
import type { StatefulNode } from '@/modules/simulation/state/StatefulNode';

export interface UdpConfig {
  mtu: number;
}

export const UDP_HEADER_LENGTH = 8; // bytes

export interface UdpDatagram {
  protocol: typeof TRANSPORT_PROTOCOL.UDP;
  source: StatefulNode;
  destination: StatefulNode;
  length: number;
  data: ApplicationData;
}

export class UDP implements TransportProtocol {
  private readonly mtu;

  constructor(config: UdpConfig) {
    this.mtu = config.mtu;
  }

  onSend(message: ApplicationMessage): TransportAction[] {
    if (UDP_HEADER_LENGTH + message.data.length > this.mtu) {
      throw Error('Message length exceeding MTU!');
    }

    const action = {
      kind: TRANSPORT_ACTION.SEND,
      data: this.encapsulate(message),
    };

    return [action];
  }

  onReceive(datagram: UdpDatagram): TransportAction[] {
    return [{
      kind: TRANSPORT_ACTION.RECEIVE,
      data: datagram.data,
    }];
  }

  onTimeout(_: number): never {
    // UDP has no concept of a timeout
    throw Error('Method not implemented.');
  }

  private encapsulate(message: ApplicationMessage): UdpDatagram {
    return {
      protocol: TRANSPORT_PROTOCOL.UDP,
      source: message.source,
      destination: message.destination,
      length: UDP_HEADER_LENGTH + message.data.length,
      data: message.data,
    };
  };
}
