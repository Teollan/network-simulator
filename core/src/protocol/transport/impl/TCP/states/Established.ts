import type { ApplicationMessage } from '@km/core/protocol/application/ApplicationData';
import type { TCB } from '@km/core/protocol/transport/impl/TCP/TCB';
import type { TcpSegment } from '@km/core/protocol/transport/impl/TCP/TcpSegment';
import { TcpState } from '@km/core/protocol/transport/impl/TCP/states/TcpState';

class Established extends TcpState {
  readonly name = 'ESTABLISHED';

  onSend(tcb: TCB, message: ApplicationMessage) {
    tcb.transmit(message);
  }

  onSyn(tcb: TCB) {
    tcb.sendSynAck();
  }

  onSynAck(tcb: TCB) {
    tcb.sendAck();
  }

  onAck(tcb: TCB, segment: TcpSegment) {
    tcb.acceptAck(segment);
  }

  onData(tcb: TCB, segment: TcpSegment) {
    tcb.acceptData(segment);
  }
}

export const ESTABLISHED: TcpState = new Established();
