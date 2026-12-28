import {
  describe,
  expect,
  it,
} from 'vitest';
import { STACK } from '@netsim/core/protocol/ProtocolStack.constants';
import { DEFAULT_TOPOLOGY_SPEC } from '@netsim/core/network/network.constants';
import { NODE_TYPE } from '@netsim/core/network/node/Node.constants';
import { ROUTING_POLICY } from '@netsim/core/routing/routing.constants';
import {
  buildScenarioNetwork,
  runScenario,
  type ScenarioResult,
} from '@netsim/core/scenario/runScenario';
import {
  scenarioSchema,
  type Scenario,
} from '@netsim/core/scenario/scenario.schema';
import { pick } from '@netsim/core/util/functional';

// The variant's network with Poisson traffic from every workstation, cut short so the tests stay fast
const makeScenario = (overrides: Partial<Scenario['simulation']> = {}): Scenario => {
  const base: Scenario = {
    seed: 1,
    topology: DEFAULT_TOPOLOGY_SPEC,
    traffic: { generators: [] },
    simulation: {
      stackId: STACK.TCP_IPV4,
      routingPolicyId: ROUTING_POLICY.LOCAL_ADAPTIVE,
      runUntil: 2_000,
      maxPacketSize: 128,
      maxHops: 64,
      ...overrides,
    },
  };

  const workstations = buildScenarioNetwork(base)
    .getNodes()
    .filter((node) => node.type === NODE_TYPE.WORKSTATION);

  return {
    ...base,
    traffic: {
      generators: workstations.map((node) => ({
        kind: 'poisson',
        id: node.id,
        sourceId: node.id,
        rate: 0.002,
        destination: { kind: 'uniform' },
        size: {
          kind: 'constant',
          size: 1024,
        },
      })),
    },
  };
};

describe('scenarioSchema', () => {
  it('should accept a complete scenario', () => {
    expect(scenarioSchema.safeParse(makeScenario()).success).toBe(true);
  });

  it('should reject a scenario without a seed', () => {
    const withoutSeed: Partial<Scenario> = makeScenario();

    delete withoutSeed.seed;

    expect(scenarioSchema.safeParse(withoutSeed).success).toBe(false);
  });

  it('should reject two generators with the same id', () => {
    const scenario = makeScenario();
    const [first] = scenario.traffic.generators;

    scenario.traffic.generators.push(first);

    expect(scenarioSchema.safeParse(scenario).success).toBe(false);
  });
});

describe('runScenario', () => {
  it('should run the scenario up to its time limit', () => {
    const { run } = runScenario(makeScenario());

    expect(run.endedAt).toBeLessThanOrEqual(2_000);
    expect(run.events).toBeGreaterThan(0);
  });

  it('should report the same run for the same scenario', () => {
    expect(runScenario(makeScenario())).toEqual(runScenario(makeScenario()));
  });

  it('should report every message the traffic sent', () => {
    const { messages, traffic } = runScenario(makeScenario());

    expect(messages.length).toBeGreaterThan(0);
    expect(traffic.originated.data.packets).toBeGreaterThanOrEqual(messages.length);
  });

  it('should report the delay between the farthest workstations', () => {
    const { farthest, messages } = runScenario(makeScenario({ runUntil: 5_000 }));

    const [a, b] = farthest!.workstations;
    const between = messages.filter(({ source, destination }) => (
      [source, destination].toSorted().join() === [a, b].toSorted().join()
    ));

    expect(farthest!.cost).toBeGreaterThan(0);
    expect(farthest!.sent).toBe(between.length);
    expect(farthest!.delivered).toBe(between.filter(({ deliveredAt }) => deliveredAt !== null).length);
  });

  it('should send the same messages from the other generators when one is removed', () => {
    const scenario = makeScenario();
    const [removed, ...others] = scenario.traffic.generators;

    const sentBy = ({ messages }: ScenarioResult, sourceIds: number[]) => {
      const labels = buildScenarioNetwork(scenario)
        .getNodes()
        .filter(({ id }) => sourceIds.includes(id))
        .map(({ label }) => label);

      return messages
        .filter(({ source }) => labels.includes(source))
        .map(({ source, destination, sentAt }) => [source, destination, sentAt]);
    };

    const all = runScenario(scenario);
    const withoutFirst = runScenario({
      ...scenario,
      traffic: { generators: others },
    });

    expect(sentBy(all, [removed.sourceId]).length).toBeGreaterThan(0);
    expect(sentBy(withoutFirst, [removed.sourceId])).toEqual([]);
    expect(sentBy(withoutFirst, others.map(pick('sourceId')))).toEqual(sentBy(all, others.map(pick('sourceId'))));
  });

  it('should run with the stack the scenario picks', () => {
    const scenario = makeScenario({ stackId: STACK.UDP_IPV4 });

    // UDP doesn't split, so every message has to fit a single datagram
    const smallMessages: Scenario = {
      ...scenario,
      traffic: {
        generators: scenario.traffic.generators.map((generator) => ({
          ...generator,
          size: {
            kind: 'constant',
            size: 64,
          },
        })),
      },
    };

    const { traffic, messages } = runScenario(smallMessages);

    expect(messages.length).toBeGreaterThan(0);
    expect(traffic.originated.data.packets).toBe(messages.length);
    expect(traffic.originated.control.packets).toBe(0);
  });

  it('should run the X.25 stack, with LAPB frames on the lines', () => {
    const { traffic, messages, drops } = runScenario(makeScenario({ stackId: STACK.TCP_X25 }));

    expect(messages.some(({ deliveredAt }) => deliveredAt !== null)).toBe(true);
    expect(traffic.transmitted.link.packets).toBeGreaterThan(0);
    expect(drops.byReason.corrupted).toBe(0);
  });
});
