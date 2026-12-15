import { create } from 'zustand';
import { toast } from 'sonner';
import { ROUTING_POLICY } from '@netsim/core/routing/routing.constants';
import { makeRoutingPolicy } from '@netsim/core/routing/makeRoutingPolicy';
import { makeProtocolStack } from '@netsim/core/protocol/makeProtocolStack';
import { STACK } from '@netsim/core/protocol/ProtocolStack.constants';
import { Simulation } from '@netsim/core/simulation/Simulation';
import type { SimulationConfig } from '@netsim/core/simulation/simulationConfig.schema';
import {
  DEFAULT_MAX_HOPS,
  DEFAULT_MAX_PACKET_SIZE,
  DEFAULT_RETRANSMISSION_TIMEOUT,
  DEFAULT_RUN_UNTIL,
} from '@netsim/core/simulation/simulation.constants';
import { getRandomSeed } from '@netsim/core/random/getRandomSeed';
import { DropReporter } from '@netsim/core/reporting/impls/DropReporter/DropReporter';
import { TraceReporter } from '@netsim/core/reporting/impls/TraceReporter/TraceReporter';
import { TrafficReporter } from '@netsim/core/reporting/impls/TrafficReporter/TrafficReporter';
import { useNetworkStore } from '@netsim/frontend/stores/useNetworkStore';
import { useTraceStore } from '@netsim/frontend/stores/useTraceStore';
import { useTrafficStore } from '@netsim/frontend/stores/useTrafficStore';
import { pick } from '@netsim/core/util/functional';

interface SimulationStore {
  simulationConfig: SimulationConfig;

  setSimulationConfig: (config: Partial<SimulationConfig>) => void;
  runSimulation: () => void;
}

export const useSimulationStore = create<SimulationStore>()((set, get) => ({
  simulationConfig: {
    stackId: STACK.TCP_IPV4,
    routingPolicyId: ROUTING_POLICY.LOCAL_ADAPTIVE,
    runUntil: DEFAULT_RUN_UNTIL,
    maxPacketSize: DEFAULT_MAX_PACKET_SIZE,
    maxHops: DEFAULT_MAX_HOPS,
    retransmissionTimeout: DEFAULT_RETRANSMISSION_TIMEOUT,
  },

  setSimulationConfig: (config) => set(({ simulationConfig }) => ({
    simulationConfig: {
      ...simulationConfig,
      ...config,
    },
  })),

  runSimulation: () => {
    const { networkLayout } = useNetworkStore.getState();

    if (!networkLayout) {
      return;
    }

    const { network } = networkLayout;
    const {
      seed = getRandomSeed(),
      stackId,
      routingPolicyId,
      runUntil,
      maxPacketSize,
      maxHops,
      retransmissionTimeout,
    } = get().simulationConfig;
    const { generators } = useTrafficStore.getState();

    const routing = makeRoutingPolicy({ kind: routingPolicyId }, seed);

    const reporters = {
      traffic: new TrafficReporter(),
      drops: new DropReporter(),
      trace: new TraceReporter(),
    };

    const simulation = new Simulation({
      seed,
      network,
      stack: makeProtocolStack({
        stack: stackId,
        mtu: maxPacketSize,
        ttl: maxHops,
        routing,
        retransmissionTimeout,
      }),
      traffic: {
        generators: generators.map(pick('config')),
      },
      observers: Object.values(reporters),
    });

    try {
      simulation.run(runUntil);
    } catch (error) {
      console.error(error);

      useTraceStore.getState().setEvents(reporters.trace.report(), seed);

      toast.error(`Simulation failed at t = ${simulation.time.toFixed(2)}`, {
        description: error instanceof Error ? error.message : String(error),
      });

      return;
    }

    useTraceStore.getState().setEvents(reporters.trace.report(), seed);

    const { delivered } = reporters.traffic.report();
    const { total: dropped } = reporters.drops.report();

    const description = `${simulation.eventCount} events · ${delivered} delivered · ${dropped} dropped`;
    const time = simulation.time.toFixed(2);

    if (simulation.pendingEventCount > 0) {
      toast.info(`Stopped at t = ${time}`, {
        description: `${description} · ${simulation.pendingEventCount} events still pending`,
      });
    } else {
      toast.success(`Simulation finished at t = ${time}`, { description });
    }
  },
}));
