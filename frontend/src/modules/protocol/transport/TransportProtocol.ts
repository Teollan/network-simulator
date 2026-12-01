import type { ApplicationMessage } from '@/modules/protocol/application/ApplicationData';
import type { TransportAction } from '@/modules/protocol/transport/TransportAction';
import type { TransportData } from '@/modules/protocol/transport/TransportData';

export interface TransportProtocol {
  onSend(message: ApplicationMessage): TransportAction[];
  onReceive(data: TransportData): TransportAction[];
  onTimeout(timerId: number): TransportAction[];
}

export const TRANSPORT_PROTOCOL = {
  TCP: 'transport::tcp',
  UDP: 'transport::udp',
} as const;
