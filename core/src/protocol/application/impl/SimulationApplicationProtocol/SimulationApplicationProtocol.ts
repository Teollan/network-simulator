import type { ApplicationData } from '@netsim/core/protocol/application/impl/SimulationApplicationProtocol/SimulationApplicationProtocol.data';
import type {
  SimulationApplicationLowerBoundary,
  SimulationApplicationUpperBoundary,
} from '@netsim/core/protocol/application/impl/SimulationApplicationProtocol/SimulationApplicationProtocol.services';
import { LAYER } from '@netsim/core/protocol/Layer';
import type {
  Protocol,
  Service,
} from '@netsim/core/protocol/Protocol';
import type { RelativeSimulationEvent } from '@netsim/core/simulation/events/SimulationEvent';
import {
  makeRequestEvent,
  makeTimerEvent,
} from '@netsim/core/simulation/events/SimulationEvent.helpers';
import type { StatefulNetwork } from '@netsim/core/simulation/state/StatefulNetwork';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';
import type { TrafficGenerator } from '@netsim/core/traffic/generator/TrafficGenerator';
import type { Transmission } from '@netsim/core/traffic/Transmission';
import { Serial } from '@netsim/core/util/Serial';

export interface SimulationApplicationProtocolConfig {
  generators: TrafficGenerator[];
  topology: StatefulNetwork;
}

interface PendingTransmission {
  generator: TrafficGenerator;
  transmission: Transmission;
}

export class SimulationApplicationProtocol implements Protocol<
  SimulationApplicationUpperBoundary,
  SimulationApplicationLowerBoundary
> {
  readonly id = 'application::simulation';
  readonly layer = LAYER.APPLICATION;

  above: Protocol<Service, SimulationApplicationUpperBoundary> | null = null;
  below: Protocol<SimulationApplicationLowerBoundary, Service> | null = null;

  private readonly host: StatefulNode;
  private readonly generators: TrafficGenerator[];
  private readonly topology: StatefulNetwork;

  private readonly messages = new Serial();
  private readonly timers = new Serial();
  private readonly pendingByTimerId = new Map<number, PendingTransmission>();

  constructor(host: StatefulNode, config: SimulationApplicationProtocolConfig) {
    this.host = host;
    this.generators = config.generators;
    this.topology = config.topology;
  }

  onStart(): RelativeSimulationEvent[] {
    return this.generators.flatMap((generator) => this.lineUp(generator, 0));
  }

  onTimer(timerId: number): RelativeSimulationEvent[] {
    const pending = this.pendingByTimerId.get(timerId);

    if (!pending) {
      return [];
    }

    this.pendingByTimerId.delete(timerId);

    const { generator, transmission } = pending;

    return [this.send(transmission), ...this.lineUp(generator, transmission.time)];
  }

  onIndication(_: SimulationApplicationLowerBoundary['indication']): RelativeSimulationEvent[] {
    return [];
  }

  private lineUp(generator: TrafficGenerator, now: number): RelativeSimulationEvent[] {
    const transmission = generator.next();

    if (!transmission) {
      return [];
    }

    const timerId = this.timers.next();

    this.pendingByTimerId.set(timerId, {
      generator,
      transmission,
    });

    return [makeTimerEvent(this, timerId, transmission.time - now)];
  }

  private send({ destinationId, size }: Transmission): RelativeSimulationEvent {
    if (!this.below) {
      throw Error('Application protocol is not connected to a transport layer!');
    }

    const data: ApplicationData = {
      id: `${this.host.id}::${this.messages.next()}`,
      length: size,
    };

    return makeRequestEvent(this.below, {
      data,
      context: {
        source: this.host,
        destination: this.topology.getNode(destinationId),
        length: size,
      },
    });
  }
}
