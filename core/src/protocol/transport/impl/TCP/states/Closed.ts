import type { ApplicationMessage } from '@netsim/core/protocol/application/impl/SimulationApplicationProtocol/SimulationApplicationProtocol.data';
import type { TCB } from '@netsim/core/protocol/transport/impl/TCP/TCB';
import { SYN_RECEIVED } from '@netsim/core/protocol/transport/impl/TCP/states/SynReceived';
import { SYN_SENT } from '@netsim/core/protocol/transport/impl/TCP/states/SynSent';
import { TcpState } from '@netsim/core/protocol/transport/impl/TCP/states/TcpState';

class Closed extends TcpState {
  readonly name = 'CLOSED';

  onSend(tcb: TCB, message: ApplicationMessage) {
    tcb.sendSyn();
    tcb.hold(message);
    tcb.become(SYN_SENT);
  }

  onSyn(tcb: TCB) {
    tcb.sendSynAck();
    tcb.become(SYN_RECEIVED);
  }
}

export const CLOSED: TcpState = new Closed();
