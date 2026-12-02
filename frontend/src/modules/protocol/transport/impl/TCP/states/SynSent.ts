import type { ApplicationMessage } from '@/modules/protocol/application/ApplicationData';
import type { TCB } from '@/modules/protocol/transport/impl/TCP/TCB';
import { SYN_RECEIVED } from '@/modules/protocol/transport/impl/TCP/states/SynReceived';
import { TcpState } from '@/modules/protocol/transport/impl/TCP/states/TcpState';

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
