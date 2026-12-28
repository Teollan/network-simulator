import type { Topology } from '@netsim/core/network/Topology';
import { TopologyBuilder } from '@netsim/core/network/builder/TopologyBuilder';
import { makeProtocolStack } from '@netsim/core/protocol/makeProtocolStack';
import {
  DropReporter,
  type DropReport,
} from '@netsim/core/reporting/impls/DropReporter/DropReporter';
import {
  FarthestPairReporter,
  type FarthestPairReport,
} from '@netsim/core/reporting/impls/FarthestPairReporter/FarthestPairReporter';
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
    endedAt: number; // ms
    events: number;
    pendingEvents: number;
  };
  traffic: TrafficReport;
  messages: MessageRecord[];
  drops: DropReport;
  farthest: FarthestPairReport | null;
}

export function buildScenarioNetwork({ seed, topology }: Scenario): Topology {
  return new TopologyBuilder(topology.seed ?? seed).build(topology);
}

export function runScenario(scenario: Scenario): ScenarioResult {
  const { seed, traffic, simulation: config } = scenario;

  const network = buildScenarioNetwork(scenario);
  const routing = makeRoutingPolicy({ kind: config.routingPolicyId });

  const reporters = {
    traffic: new TrafficReporter(),
    messages: new MessageReporter(),
    drops: new DropReporter(),
    farthest: new FarthestPairReporter(),
  };

  const simulation = new Simulation({
    seed,
    topology: {
      nodes: network.getNodes(),
      links: network.getLinks(),
    },
    stack: makeProtocolStack({
      stack: config.stackId,
      mtu: config.maxPacketSize,
      ttl: config.maxHops,
      retransmissionTimeout: config.retransmissionTimeout,
      lapbT1: config.lapbT1,
    }),
    routing,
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
    farthest: reporters.farthest.report(),
  };
}
