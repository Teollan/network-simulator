import type { ApplicationMessage } from '@netsim/core/protocol/application/impl/SimulationApplicationProtocol/SimulationApplicationProtocol.data';
import type { TransportAction } from '@netsim/core/protocol/transport/TransportAction';
import type { TransportData } from '@netsim/core/protocol/transport/TransportData';

export interface TransportProtocol {
  onSend(message: ApplicationMessage): TransportAction[];
  onReceive(data: TransportData): TransportAction[];
  onTimeout(timerId: number): TransportAction[];
}
