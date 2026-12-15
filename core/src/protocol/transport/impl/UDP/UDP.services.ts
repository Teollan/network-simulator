import type { ApplicationData } from '@netsim/core/protocol/application/impl/SimulationApplicationProtocol/SimulationApplicationProtocol.data';
import type { Operation } from '@netsim/core/protocol/Protocol';
import type { UdpDatagram } from '@netsim/core/protocol/transport/impl/UDP/UDP.datagram';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';

export interface UdpUpperBoundary {
  request: Operation<ApplicationData, {
    source: StatefulNode;
    destination: StatefulNode;
    length: number; // bytes
  }>;
  indication: Operation<ApplicationData, {
    previous: StatefulNode;
  }>;
  response: never;
  confirm: never;
}

export interface UdpLowerBoundary {
  request: Operation<UdpDatagram<ApplicationData>, {
    source: StatefulNode;
    destination: StatefulNode;
    length: number; // bytes
  }>;
  indication: Operation<UdpDatagram<ApplicationData>, {
    previous: StatefulNode;
  }>;
  response: never;
  confirm: never;
}
