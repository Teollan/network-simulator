import {
  byTimeAndSerial,
  SIMULATION_EVENT,
  type RelativeSimulationEvent,
  type SimulationEvent,
  type SimulationEventKind,
} from '@netsim/core/simulation/events/SimulationEvent';
import { PriorityQueue } from '@netsim/core/util/PriorityQueue/PriorityQueue';
import type {
  RoutingPolicy,
  RoutingTable,
} from '@netsim/core/routing/RoutingPolicy';
import { StatefulNetwork } from '@netsim/core/simulation/state/StatefulNetwork';
import { Serial } from '@netsim/core/util/Serial';
import type { SimulationEventHandler } from '@netsim/core/simulation/events/handlers/handlers.typedef';
import { Random } from 'random';
import type { TrafficConfig } from '@netsim/core/traffic/generator/generator.typedefs';
import { makeTrafficGenerator } from '@netsim/core/traffic/generator/makeTrafficGenerator';
import { Gremlin } from '@netsim/core/gremlin/Gremlin';
import type { ProtocolStackFactory } from '@netsim/core/protocol/ProtocolStack';
import type { SimulationObserver } from '@netsim/core/simulation/SimulationObserver';
import { handleRequest } from '@netsim/core/simulation/events/handlers/handleRequest';
import { handleIndication } from '@netsim/core/simulation/events/handlers/handleIndication';
import { handleResponse } from '@netsim/core/simulation/events/handlers/handleResponse';
import { handleConfirm } from '@netsim/core/simulation/events/handlers/handleConfirm';
import { handleTimer } from '@netsim/core/simulation/events/handlers/handleTimer';
import { handleTimerCancel } from '@netsim/core/simulation/events/handlers/handleTimerCancel';
import { handleRoutingTableUpdate } from '@netsim/core/simulation/events/handlers/handleRoutingTableUpdate';
import { handlePhysicalCorruption } from '@netsim/core/simulation/events/handlers/physical/handlePhysicalCorruption';
import { handlePhysicalRxEnd } from '@netsim/core/simulation/events/handlers/physical/handlePhysicalRxEnd';
import { handlePhysicalTxEnd } from '@netsim/core/simulation/events/handlers/physical/handlePhysicalTxEnd';
import { handlePhysicalTxStart } from '@netsim/core/simulation/events/handlers/physical/handlePhysicalTxStart';
import type { TopologyDTO } from '@netsim/core/network/TopologyDTO';

export interface SimulationConfig {
  seed: number;
  topology: TopologyDTO;
  stack: ProtocolStackFactory;
  routing: RoutingPolicy;
  traffic: TrafficConfig; // TODO: DI it properly
  observers?: SimulationObserver[];
}

export class Simulation {
  private eventsSerial = new Serial();
  private events = new PriorityQueue<SimulationEvent>(byTimeAndSerial);
  private cancelled = new Set<number>();

  private handledEventCount = 0;
  private clock = 0;

  readonly network: StatefulNetwork;
  readonly gremlin: Gremlin;

  readonly seed: number;
  readonly random: Random;

  private readonly observers: SimulationObserver[];

  private handlersByEventKind: { [K in SimulationEventKind]: SimulationEventHandler<K>[] } = {
    [SIMULATION_EVENT.REQUEST]: [handleRequest],
    [SIMULATION_EVENT.INDICATION]: [handleIndication],
    [SIMULATION_EVENT.RESPONSE]: [handleResponse],
    [SIMULATION_EVENT.CONFIRM]: [handleConfirm],
    [SIMULATION_EVENT.TIMER]: [handleTimer],
    [SIMULATION_EVENT.TIMER_CANCEL]: [handleTimerCancel],
    [SIMULATION_EVENT.DROP]: [],
    [SIMULATION_EVENT.BUFFER_CHANGE]: [],
    [SIMULATION_EVENT.ROUTING_TABLE_UPDATE]: [handleRoutingTableUpdate],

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

    const generators = config.traffic.generators.map(makeTrafficGenerator(config.seed, config.topology));

    this.network = new StatefulNetwork(config.topology, (host, topology) => config.stack.make(host, {
      topology,
      routing: config.routing,
      generators: generators.filter(({ sourceId }) => sourceId === host.id),
    }));

    for (const [host, table] of config.routing.computeTables?.(this.network) ?? []) {
      host.stack.network.loadRoutingTable(table);
    }

    this.gremlin = new Gremlin(config.seed);

    for (const { stack } of this.network.getNodes()) {
      for (const protocol of [stack.application, stack.transport, stack.network, stack.dataLink, stack.physical]) {
        this.schedule(...protocol.onStart?.() ?? []);
      }
    }

    for (const observer of this.observers) {
      observer.onInit?.(this);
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

  getRoutingTable(nodeId: number): RoutingTable {
    return this.network.getNode(nodeId).stack.network.getRoutingTable();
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

  cancel<K extends SimulationEventKind>(kind: K, matches: (event: SimulationEvent<K>) => boolean): void {
    for (const event of this.events.toArray()) {
      if (event.kind === kind && matches(event as SimulationEvent<K>)) {
        this.cancelled.add(event.serial);
      }
    }
  }
}
