import type {
  SIMULATION_EVENT,
  SimulationEvent,
} from '@netsim/core/simulation/events/SimulationEvent';

export function handleRoutingTableUpdate(
  event: SimulationEvent<typeof SIMULATION_EVENT.ROUTING_TABLE_UPDATE>,
) {
  const { host, table } = event.data;

  host.stack.network.loadRoutingTable(table);
}
