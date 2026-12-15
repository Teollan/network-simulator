import { LAYER } from '@netsim/core/protocol/Layer';
import type {
  SimulationPhysicalLowerBoundary,
  SimulationPhysicalUpperBoundary,
} from '@netsim/core/protocol/physical/impl/SimulationPhysicalProtocol/SimulationPhysicalProtocol.services';
import type {
  Protocol,
  Service,
} from '@netsim/core/protocol/Protocol';
import {
  type RelativeSimulationEvent,
  SIMULATION_EVENT,
} from '@netsim/core/simulation/events/SimulationEvent';
import {
  makeConfirmEvent,
  makeIndicationEvent,
} from '@netsim/core/simulation/events/SimulationEvent.helpers';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';

export class SimulationPhysicalProtocol implements Protocol<SimulationPhysicalUpperBoundary, SimulationPhysicalLowerBoundary> {
  readonly id = 'physical::simulation';
  readonly layer = LAYER.PHYSICAL;

  above: Protocol<Service, SimulationPhysicalUpperBoundary> | null = null;
  below: Protocol<SimulationPhysicalLowerBoundary, Service> | null = null;

  private readonly host: StatefulNode;

  constructor(host: StatefulNode) {
    this.host = host;
  }

  onRequest({ data: frame, context }: SimulationPhysicalUpperBoundary['request']): RelativeSimulationEvent[] {
    return [{
      kind: SIMULATION_EVENT.PHYSICAL_TX_START,
      data: {
        transmission: {
          sender: this,
          source: this.host,
          destination: context.next,
          frame,
          length: context.length,
          corrupted: false,
        },
      },
      eta: 0,
    }];
  }

  onIndication(indication: SimulationPhysicalLowerBoundary['indication']): RelativeSimulationEvent[] {
    if (!this.above) {
      throw Error('Physical protocol is not connected to a data link layer!');
    }

    return [makeIndicationEvent(this.above, indication)];
  }

  onConfirm(confirm: SimulationPhysicalLowerBoundary['confirm']): RelativeSimulationEvent[] {
    if (!this.above) {
      throw Error('Physical protocol is not connected to a data link layer!');
    }

    return [makeConfirmEvent(this.above, confirm)];
  }
}
