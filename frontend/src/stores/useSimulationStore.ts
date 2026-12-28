import { create } from 'zustand';
import { toast } from 'sonner';
import { LocalAdaptiveRP } from '@netsim/core/routing/LocalAdaptiveRP/LocalAdaptiveRP';
import type { RoutingTable } from '@netsim/core/routing/RoutingPolicy';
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
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';
import { getRandomSeed } from '@netsim/core/random/getRandomSeed';
import { DropReporter } from '@netsim/core/reporting/impls/DropReporter/DropReporter';
import { TraceReporter } from '@netsim/core/reporting/impls/TraceReporter/TraceReporter';
import { TrafficReporter } from '@netsim/core/reporting/impls/TrafficReporter/TrafficReporter';
import { useTopologyStore } from '@netsim/frontend/stores/topology/useTopologyStore';
import { useTraceStore } from '@netsim/frontend/stores/useTraceStore';
import { useTrafficStore } from '@netsim/frontend/stores/useTrafficStore';
import { constantly } from '@netsim/core/util/functional';
import { layoutToTopology } from '@netsim/frontend/stores/topology/layoutToTopology';
import { skipDisabledTraffic } from '@netsim/frontend/stores/topology/skipDisabledTraffic';

interface SimulationSession {
  simulation: Simulation;
  reporters: {
    traffic: TrafficReporter;
    drops: DropReporter;
    trace: TraceReporter;
  };
  hopTables: Map<StatefulNode, RoutingTable>;
  hasRun: boolean;
}

interface SimulationStore {
  simulationConfig: SimulationConfig;
  session: SimulationSession | null;

  setSimulationConfig: (config: Partial<SimulationConfig>) => void;
  initSimulation: () => void;
  runSimulation: () => void;
  resetSimulation: () => void;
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
  session: null,

  setSimulationConfig: (config) => set(({ simulationConfig }) => ({
    simulationConfig: {
      ...simulationConfig,
      ...config,
    },
    session: null,
  })),

  initSimulation: () => {
    const { layout } = useTopologyStore.getState();

    if (!layout) {
      return;
    }

    const topology = layoutToTopology(layout);

    const {
      seed = getRandomSeed(),
      stackId,
      routingPolicyId,
      maxPacketSize,
      maxHops,
      retransmissionTimeout,
    } = get().simulationConfig;

    const { generators } = useTrafficStore.getState();

    const routing = makeRoutingPolicy({ kind: routingPolicyId });

    const reporters = {
      traffic: new TrafficReporter(),
      drops: new DropReporter(),
      trace: new TraceReporter(),
    };

    const simulation = new Simulation({
      seed,
      topology,
      stack: makeProtocolStack({
        stack: stackId,
        mtu: maxPacketSize,
        ttl: maxHops,
        retransmissionTimeout,
      }),
      routing,
      traffic: {
        generators: skipDisabledTraffic(generators, layout),
      },
      observers: Object.values(reporters),
    });

    const hopTables = new LocalAdaptiveRP({ metric: constantly(1) }).computeTables(simulation.network);

    set({
      session: {
        simulation,
        reporters,
        hopTables,
        hasRun: false,
      },
    });

    useTraceStore.getState().clearEvents();
  },

  runSimulation: () => {
    const { session, simulationConfig } = get();

    if (!session || session.hasRun) {
      return;
    }

    const { simulation, reporters } = session;
    const { seed } = simulation;

    set({
      session: {
        ...session,
        hasRun: true,
      },
    });

    try {
      simulation.run(simulationConfig.runUntil);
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

  resetSimulation: () => set({ session: null }),
}));

useTopologyStore.subscribe((state, previousState) => {
  if (state.layout !== previousState.layout) {
    useSimulationStore.getState().resetSimulation();
  }
});

useTrafficStore.subscribe((state, previousState) => {
  if (state.generators !== previousState.generators) {
    useSimulationStore.getState().resetSimulation();
  }
});
