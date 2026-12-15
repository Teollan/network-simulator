import type { Network } from '@netsim/core/network/Network';
import {
  byTimeAndSerial,
  SIMULATION_EVENT,
  type RelativeSimulationEvent,
  type SimulationEvent,
  type SimulationEventKind,
} from '@netsim/core/simulation/events/SimulationEvent';
import { PriorityQueue } from '@netsim/core/util/PriorityQueue/PriorityQueue';
import { StatefulNetwork } from '@netsim/core/simulation/state/StatefulNetwork';
import { handleApplicationSend } from '@netsim/core/simulation/events/handlers/application/handleApplicationSend';
import { pollTrafficGenerator } from '@netsim/core/simulation/events/handlers/application/pollTrafficGenerator';
import { handleApplicationReceive } from '@netsim/core/simulation/events/handlers/application/handleApplicationReceive';
import { handleNetworkSend } from '@netsim/core/simulation/events/handlers/network/handleNetworkSend';
import { handleNetworkReceive } from '@netsim/core/simulation/events/handlers/network/handleNetworkReceive';
import { handleNetworkDrop } from '@netsim/core/simulation/events/handlers/network/handleNetworkDrop';
import { handleDataLinkForward } from '@netsim/core/simulation/events/handlers/data-link/handleDataLinkForward';
import { handleDataLinkReceive } from '@netsim/core/simulation/events/handlers/data-link/handleDataLinkReceive';
import { handleDataLinkTimeout } from '@netsim/core/simulation/events/handlers/data-link/handleDataLinkTimeout';
import { Serial } from '@netsim/core/util/Serial';
import type { SimulationEventHandler } from '@netsim/core/simulation/events/handlers/handlers.typedef';
import { MessageFactory } from '@netsim/core/traffic/MessageFactory';
import { Random } from 'random';
import type { TrafficConfig } from '@netsim/core/traffic/generator/generator.typedefs';
import type { TrafficGenerator } from '@netsim/core/traffic/generator/TrafficGenerator';
import { makeTrafficGenerator } from '@netsim/core/traffic/generator/makeTrafficGenerator';
import { Gremlin } from '@netsim/core/gremlin/Gremlin';
import { handleDataLinkPump } from '@netsim/core/simulation/events/handlers/data-link/handleDataLinkPump';
import { handleNetworkRoute } from '@netsim/core/simulation/events/handlers/network/handleNetworkRoute';
import { handleTransportSend } from '@netsim/core/simulation/events/handlers/transport/handleTransportSend';
import { handleTransportReceive } from '@netsim/core/simulation/events/handlers/transport/handleTransportReceive';
import { handleTransportTimeout } from '@netsim/core/simulation/events/handlers/transport/handleTransportTimeout';
import type { Stack } from '@netsim/core/simulation/state/StatefulNode';
import type { SimulationObserver } from '@netsim/core/simulation/SimulationObserver';
import { handleRequest } from '@netsim/core/simulation/events/handlers/handleRequest';
import { handleIndication } from '@netsim/core/simulation/events/handlers/handleIndication';
import { handleResponse } from '@netsim/core/simulation/events/handlers/handleResponse';
import { handleConfirm } from '@netsim/core/simulation/events/handlers/handleConfirm';
import { handleTimer } from '@netsim/core/simulation/events/handlers/handleTimer';
import { handleTimerCancel } from '@netsim/core/simulation/events/handlers/handleTimerCancel';
import { handlePhysicalCorruption } from '@netsim/core/simulation/events/handlers/physical/handlePhysicalCorruption';
import { handlePhysicalRxEnd } from '@netsim/core/simulation/events/handlers/physical/handlePhysicalRxEnd';
import { handlePhysicalTxEnd } from '@netsim/core/simulation/events/handlers/physical/handlePhysicalTxEnd';
import { handlePhysicalTxStart } from '@netsim/core/simulation/events/handlers/physical/handlePhysicalTxStart';

export interface SimulationConfig {
  seed: number;
  network: Network;
  stack: Stack;
  traffic: TrafficConfig;
  observers?: SimulationObserver[];
}

export class Simulation {
  private eventsSerial = new Serial();
  private events = new PriorityQueue<SimulationEvent>(byTimeAndSerial);
  // serials of queued events that must not happen
  private cancelled = new Set<number>();

  // events that happened so far; attach a TraceReporter to keep the events themselves
  private handledEventCount = 0;
  private clock = 0;

  readonly network: StatefulNetwork;
  readonly generators: TrafficGenerator[];
  readonly gremlin: Gremlin;

  readonly messages: MessageFactory;

  readonly seed: number;
  readonly random: Random;

  private readonly observers: SimulationObserver[];

  private handlersByEventKind: { [K in SimulationEventKind]: SimulationEventHandler<K>[] } = {
    // Stack agnostic events
    [SIMULATION_EVENT.REQUEST]: [handleRequest],
    [SIMULATION_EVENT.INDICATION]: [handleIndication],
    [SIMULATION_EVENT.RESPONSE]: [handleResponse],
    [SIMULATION_EVENT.CONFIRM]: [handleConfirm],
    [SIMULATION_EVENT.TIMER]: [handleTimer],
    [SIMULATION_EVENT.TIMER_CANCEL]: [handleTimerCancel],
    [SIMULATION_EVENT.DROP]: [],

    // Stack specific events
    [SIMULATION_EVENT.APPLICATION_SEND]: [handleApplicationSend, pollTrafficGenerator],
    [SIMULATION_EVENT.APPLICATION_RECEIVE]: [handleApplicationReceive],

    [SIMULATION_EVENT.TRANSPORT_SEND]: [handleTransportSend],
    [SIMULATION_EVENT.TRANSPORT_RECEIVE]: [handleTransportReceive],
    [SIMULATION_EVENT.TRANSPORT_TIMEOUT]: [handleTransportTimeout],

    [SIMULATION_EVENT.NETWORK_SEND]: [handleNetworkSend],
    [SIMULATION_EVENT.NETWORK_ROUTE]: [handleNetworkRoute],
    [SIMULATION_EVENT.NETWORK_RECEIVE]: [handleNetworkReceive],
    [SIMULATION_EVENT.NETWORK_DROP]: [handleNetworkDrop],

    [SIMULATION_EVENT.DATA_LINK_FORWARD]: [handleDataLinkForward],
    [SIMULATION_EVENT.DATA_LINK_PUMP]: [handleDataLinkPump],
    [SIMULATION_EVENT.DATA_LINK_RECEIVE]: [handleDataLinkReceive],
    [SIMULATION_EVENT.DATA_LINK_TIMEOUT]: [handleDataLinkTimeout],

    [SIMULATION_EVENT.PHYSICAL_TX_START]: [handlePhysicalTxStart],
    [SIMULATION_EVENT.PHYSICAL_TX_END]: [handlePhysicalTxEnd],
    [SIMULATION_EVENT.PHYSICAL_RX_START]: [],
    [SIMULATION_EVENT.PHYSICAL_RX_END]: [handlePhysicalRxEnd],
    [SIMULATION_EVENT.PHYSICAL_CORRUPTION]: [handlePhysicalCorruption],
  };

  constructor(config: SimulationConfig) {
    this.seed = config.seed;
    this.random = new Random(config.seed);
    this.observers = config.observers ?? [];

    this.network = new StatefulNetwork(config.network, config.stack);
    config.stack.init?.(this.network);

    this.generators = config.traffic.generators.map(makeTrafficGenerator(this));

    this.gremlin = new Gremlin(config.seed);

    this.messages = new MessageFactory();

    for (const generator of this.generators) {
      this.scheduleTransmission(generator);
    }
  }

  get pendingEvents(): readonly SimulationEvent[] {
    return this.events.toArray().filter(({ serial }) => !this.cancelled.has(serial));
  }

  get eventCount() {
    return this.handledEventCount;
  }

  get pendingEventCount() {
    return this.events.length - this.cancelled.size;
  }

  get time() {
    return this.clock;
  }

  run(until = Infinity) {
    while (this.events.length > 0) {
      const event = this.events.peek();

      if (!event || event.time > until) {
        break;
      }

      this.events.pop();

      if (this.cancelled.delete(event.serial)) {
        continue;
      }

      this.clock = event.time;

      this.handledEventCount++;

      for (const observer of this.observers) {
        observer.onEvent(event);
      }

      const handlers = this.handlersByEventKind[event.kind] as SimulationEventHandler<typeof event.kind>[];

      for (const handler of handlers) {
        handler(event, this);
      }
    }
  }

  schedule(...events: RelativeSimulationEvent[]): void {
    for (const { eta, ...event } of events) {
      if (eta < 0) {
        throw Error(`Event ${event.kind} scheduled with ${this.clock + eta}, before the clock at ${this.clock}!`);
      }

      this.events.push(({
        ...event,
        time: this.clock + eta,
        serial: this.eventsSerial.next(),
      }));
    }
  }

  // cancels every pending event of the kind that matches, e.g. a timer that is no longer needed
  cancel<K extends SimulationEventKind>(kind: K, matches: (event: SimulationEvent<K>) => boolean): void {
    for (const event of this.events.toArray()) {
      if (event.kind === kind && matches(event as SimulationEvent<K>)) {
        this.cancelled.add(event.serial);
      }
    }
  }

  scheduleTransmission(generator: TrafficGenerator): void {
    const transmission = generator.next();

    if (!transmission) {
      return;
    }

    this.schedule({
      kind: SIMULATION_EVENT.APPLICATION_SEND,
      data: {
        message: {
          source: this.network.getNode(generator.sourceId),
          destination: this.network.getNode(transmission.destinationId),
          data: this.messages.fromTransmission(transmission),
        },
        generator,
      },
      eta: transmission.time - this.clock,
    });
  }
}
