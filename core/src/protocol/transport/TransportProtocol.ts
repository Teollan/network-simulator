import type { ApplicationMessage } from '@km/core/protocol/application/ApplicationData';
import type { TransportAction } from '@km/core/protocol/transport/TransportAction';
import type { TransportData } from '@km/core/protocol/transport/TransportData';

export interface TransportProtocol {
  onSend(message: ApplicationMessage): TransportAction[];
  onReceive(data: TransportData): TransportAction[];
  onTimeout(timerId: number): TransportAction[];
}
