import type { Network } from '@netsim/core/network/Network';
import { TopologyBuilder } from '@netsim/core/network/builder/TopologyBuilder';
import { makeProtocolStack } from '@netsim/core/protocol/makeProtocolStack';
import {
  DropReporter,
  type DropReport,
} from '@netsim/core/reporting/impls/DropReporter/DropReporter';
import {
  MessageReporter,
  type MessageRecord,
} from '@netsim/core/reporting/impls/MessageReporter/MessageReporter';
import {
  TrafficReporter,
  type TrafficReport,
} from '@netsim/core/reporting/impls/TrafficReporter/TrafficReporter';
import { makeRoutingPolicy } from '@netsim/core/routing/makeRoutingPolicy';
import type { Scenario } from '@netsim/core/scenario/scenario.schema';
import { Simulation } from '@netsim/core/simulation/Simulation';

export interface ScenarioResult {
  run: {
    endedAt: number; // ms of simulated time
    events: number;
    pendingEvents: number; // > 0 if runUntil cut the run short
  };
  traffic: TrafficReport;
  messages: MessageRecord[];
  drops: DropReport;
}

export function buildScenarioNetwork({ seed, topology }: Scenario): Network {
  return new TopologyBuilder(topology.seed ?? seed).build(topology);
}

export function runScenario(scenario: Scenario): ScenarioResult {
  const { seed, traffic, simulation: config } = scenario;

  const routing = makeRoutingPolicy({ kind: config.routingPolicyId }, seed);

  const reporters = {
    traffic: new TrafficReporter(),
    messages: new MessageReporter(),
    drops: new DropReporter(),
  };

  const simulation = new Simulation({
    seed,
    network: buildScenarioNetwork(scenario),
    stack: makeProtocolStack({
      stack: config.stackId,
      mtu: config.maxPacketSize,
      ttl: config.maxHops,
      routing,
      retransmissionTimeout: config.retransmissionTimeout,
      lapbT1: config.lapbT1,
    }),
    traffic,
    observers: Object.values(reporters),
  });

  simulation.run(config.runUntil);

  return {
    run: {
      endedAt: simulation.time,
      events: simulation.eventCount,
      pendingEvents: simulation.pendingEventCount,
    },
    traffic: reporters.traffic.report(),
    messages: reporters.messages.report(),
    drops: reporters.drops.report(),
  };
}
