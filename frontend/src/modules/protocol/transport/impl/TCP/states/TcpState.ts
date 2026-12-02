import type { ApplicationMessage } from '@/modules/protocol/application/ApplicationData';
import type { TCB } from '@/modules/protocol/transport/impl/TCP/TCB';
import type { TcpSegment } from '@/modules/protocol/transport/impl/TCP/TcpSegment';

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

  onData(_tcb: TCB, _segment: TcpSegment) {
    // ignored
  }
}
