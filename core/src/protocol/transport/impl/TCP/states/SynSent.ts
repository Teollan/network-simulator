import type { ApplicationMessage } from '@netsim/core/protocol/application/impl/SimulationApplicationProtocol/SimulationApplicationProtocol.data';
import type { TCB } from '@netsim/core/protocol/transport/impl/TCP/TCB';
import { SYN_RECEIVED } from '@netsim/core/protocol/transport/impl/TCP/states/SynReceived';
import { TcpState } from '@netsim/core/protocol/transport/impl/TCP/states/TcpState';

class SynSent extends TcpState {
  readonly name = 'SYN_SENT';

  onSend(tcb: TCB, message: ApplicationMessage) {
    tcb.hold(message);
  }

  onSyn(tcb: TCB) {
    tcb.sendSynAck();
    tcb.become(SYN_RECEIVED);
  }

  onSynAck(tcb: TCB) {
    tcb.sendAck();
    tcb.establish();
  }
}

export const SYN_SENT: TcpState = new SynSent();
