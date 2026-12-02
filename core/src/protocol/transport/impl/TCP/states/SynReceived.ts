import type { ApplicationMessage } from '@km/core/protocol/application/ApplicationData';
import type { TCB } from '@km/core/protocol/transport/impl/TCP/TCB';
import type { TcpSegment } from '@km/core/protocol/transport/impl/TCP/TcpSegment';
import { TcpState } from '@km/core/protocol/transport/impl/TCP/states/TcpState';

class SynReceived extends TcpState {
  readonly name = 'SYN_RECEIVED';

  onSend(tcb: TCB, message: ApplicationMessage) {
    tcb.hold(message);
  }

  onSyn(tcb: TCB) {
    tcb.sendSynAck();
  }

  onSynAck(tcb: TCB) {
    tcb.sendAck();
    tcb.establish();
  }

  onAck(tcb: TCB, segment: TcpSegment) {
    tcb.establish();
    tcb.acceptAck(segment);
  }

  onData(tcb: TCB, segment: TcpSegment) {
    tcb.establish();
    tcb.acceptData(segment);
  }
}

export const SYN_RECEIVED: TcpState = new SynReceived();
