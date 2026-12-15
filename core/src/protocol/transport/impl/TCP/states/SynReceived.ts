import type { ApplicationMessage } from '@netsim/core/protocol/application/impl/SimulationApplicationProtocol/SimulationApplicationProtocol.data';
import type { TCB } from '@netsim/core/protocol/transport/impl/TCP/TCB';
import type { TcpSegment } from '@netsim/core/protocol/transport/impl/TCP/TCP.segment';
import type { TcpLowerBoundary } from '@netsim/core/protocol/transport/impl/TCP/TCP.services';
import { TcpState } from '@netsim/core/protocol/transport/impl/TCP/states/TcpState';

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

  onData(tcb: TCB, segment: TcpSegment, context: TcpLowerBoundary['indication']['context']) {
    tcb.establish();
    tcb.acceptData(segment, context);
  }
}

export const SYN_RECEIVED: TcpState = new SynReceived();
