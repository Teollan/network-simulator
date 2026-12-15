import type { ApplicationMessage } from '@netsim/core/protocol/application/impl/SimulationApplicationProtocol/SimulationApplicationProtocol.data';
import type { TCB } from '@netsim/core/protocol/transport/impl/TCP/TCB';
import type { TcpSegment } from '@netsim/core/protocol/transport/impl/TCP/TCP.segment';
import type { TcpLowerBoundary } from '@netsim/core/protocol/transport/impl/TCP/TCP.services';

export abstract class TcpState {
  abstract readonly name: string;

  onSend(_tcb: TCB, _message: ApplicationMessage) {
    // ignored
  }

  onSyn(_tcb: TCB) {
    // ignored
  }

  onSynAck(_tcb: TCB) {
    // ignored
  }

  onAck(_tcb: TCB, _segment: TcpSegment) {
    // ignored
  }

  onData(_tcb: TCB, _segment: TcpSegment, _context: TcpLowerBoundary['indication']['context']) {
    // ignored
  }
}
