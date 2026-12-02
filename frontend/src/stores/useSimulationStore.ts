import { create } from 'zustand';
import { toast } from 'sonner';
import { ROUTING_POLICY } from '@km/core/routing/routing.constants';
import { makeRoutingPolicy } from '@km/core/routing/makeRoutingPolicy';
import { makeProtocolStack } from '@km/core/protocol/makeProtocolStack';
import { TRANSPORT_PROTOCOL } from '@km/core/protocol/transport/TransportData';
import { Simulation } from '@km/core/simulation/Simulation';
import type { SimulationConfig } from '@km/core/simulation/simulationConfig.schema';
import {
  DEFAULT_MAX_HOPS,
  DEFAULT_MAX_PACKET_SIZE,
  DEFAULT_RUN_UNTIL,
} from '@km/core/simulation/simulation.constants';
import { getRandomSeed } from '@km/core/random/getRandomSeed';
import { DropReporter } from '@km/core/reporting/impls/DropReporter/DropReporter';
import { TrafficReporter } from '@km/core/reporting/impls/TrafficReporter/TrafficReporter';
import { useNetworkStore } from '@/stores/useNetworkStore';
import { useTraceStore } from '@/stores/useTraceStore';
import { useTrafficStore } from '@/stores/useTrafficStore';
import { pick } from '@km/core/util/functional';

interface SimulationStore {
  simulationConfig: SimulationConfig;

  setSimulationConfig: (config: Partial<SimulationConfig>) => void;
  runSimulation: () => void;
}

export const useSimulationStore = create<SimulationStore>()((set, get) => ({
  simulationConfig: {
    // UDP never splits, so it can't carry the default message size; TCP can
    transportProtocolId: TRANSPORT_PROTOCOL.TCP,
    routingPolicyId: ROUTING_POLICY.HOT_POTATO,
    runUntil: DEFAULT_RUN_UNTIL,
    maxPacketSize: DEFAULT_MAX_PACKET_SIZE,
    maxHops: DEFAULT_MAX_HOPS,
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
      transportProtocolId,
      routingPolicyId,
      runUntil,
      maxPacketSize,
      maxHops,
    } = get().simulationConfig;
    const { generators } = useTrafficStore.getState();

    const routing = makeRoutingPolicy({ kind: routingPolicyId }, seed);

    const reporters = {
      traffic: new TrafficReporter(),
      drops: new DropReporter(),
    };

    const simulation = new Simulation({
      seed,
      network,
      stack: makeProtocolStack({
        transport: transportProtocolId,
        mtu: maxPacketSize,
        ttl: maxHops,
        routing,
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

      // INFO: the trace ends with the event whose handler failed
      useTraceStore.getState().setEvents(simulation.trace, seed);

      toast.error(`Simulation failed at t = ${simulation.time.toFixed(2)}`, {
        description: error instanceof Error ? error.message : String(error),
      });

      return;
    }

    useTraceStore.getState().setEvents(simulation.trace, seed);

    const { delivered } = reporters.traffic.report();
    const { total: dropped } = reporters.drops.report();

    const description = `${simulation.trace.length} events · ${delivered} delivered · ${dropped} dropped`;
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
