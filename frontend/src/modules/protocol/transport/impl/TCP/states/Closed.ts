import type { ApplicationMessage } from '@/modules/protocol/application/ApplicationData';
import type { TCB } from '@/modules/protocol/transport/impl/TCP/TCB';
import { SYN_RECEIVED } from '@/modules/protocol/transport/impl/TCP/states/SynReceived';
import { SYN_SENT } from '@/modules/protocol/transport/impl/TCP/states/SynSent';
import { TcpState } from '@/modules/protocol/transport/impl/TCP/states/TcpState';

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
