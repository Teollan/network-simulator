import type { ApplicationData } from '@netsim/core/protocol/application/impl/SimulationApplicationProtocol/SimulationApplicationProtocol.data';
import type { Operation } from '@netsim/core/protocol/Protocol';
import type { TcpSegment } from '@netsim/core/protocol/transport/impl/TCP/TCP.segment';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';

export interface TcpUpperBoundary {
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

export interface TcpLowerBoundary {
  request: Operation<TcpSegment, {
    source: StatefulNode;
    destination: StatefulNode;
    length: number; // bytes
  }>;
  indication: Operation<TcpSegment, {
    previous: StatefulNode;
  }>;
  response: never;
  confirm: never;
}
