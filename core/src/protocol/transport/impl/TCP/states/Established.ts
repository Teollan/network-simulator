import type { ApplicationMessage } from '@netsim/core/protocol/application/impl/SimulationApplicationProtocol/SimulationApplicationProtocol.data';
import type { TCB } from '@netsim/core/protocol/transport/impl/TCP/TCB';
import type { TcpSegment } from '@netsim/core/protocol/transport/impl/TCP/TCP.segment';
import type { TcpLowerBoundary } from '@netsim/core/protocol/transport/impl/TCP/TCP.services';
import { TcpState } from '@netsim/core/protocol/transport/impl/TCP/states/TcpState';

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

  onData(tcb: TCB, segment: TcpSegment, context: TcpLowerBoundary['indication']['context']) {
    tcb.acceptData(segment, context);
  }
}

export const ESTABLISHED: TcpState = new Established();
