import {
  memo,
  useState,
  type MouseEvent,
} from 'react';
import {
  useNodesData,
  useReactFlow,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import { X } from 'lucide-react';
import { cn } from 'cn';
import { Button } from '@netsim/frontend/components/ui/Button';
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@netsim/frontend/components/ui/Tabs';
import type { RoutingTableFlowNode } from '@netsim/frontend/modules/graph/model/makeRoutingTableNode';
import { useTopologyStore } from '@netsim/frontend/stores/topology/useTopologyStore';
import { useSimulationStore } from '@netsim/frontend/stores/useSimulationStore';

const METRIC = {
  WEIGHT: 'weight',
  HOPS: 'hops',
} as const;

type Metric = typeof METRIC[keyof typeof METRIC];

const suppressContextMenu = (event: MouseEvent) => {
  event.preventDefault();
  event.stopPropagation();
};

const getPlaceholder = (isDisabled: boolean, isInitialized: boolean) => {
  if (isDisabled) {
    return 'This node is disabled';
  }

  return isInitialized ? 'No routes' : 'Not loaded yet: init the simulation first';
};

export const RoutingTableNode = memo(({ id, data, selected }: NodeProps<RoutingTableFlowNode>) => {
  const { session } = useSimulationStore();
  const { layout } = useTopologyStore();
  const { deleteElements } = useReactFlow();
  const [metric, setMetric] = useState<Metric>(METRIC.WEIGHT);

  const source = useNodesData<Node<{ label: string }>>(data.nodeId.toString());

  if (!source) {
    return null;
  }

  const { label } = source.data;

  const isDisabled = layout?.disabledNodes.has(data.nodeId) ?? false;

  const host = isDisabled ? undefined : session?.simulation.network.getNode(data.nodeId);
  const transits = host?.getAdjacentNodes() ?? [];

  const table = metric === METRIC.HOPS
    ? host && session?.hopTables.get(host)
    : host && session?.simulation.getRoutingTable(data.nodeId);

  return (
    <Tabs
      value={metric}
      onValueChange={(value) => setMetric(value as Metric)}
      className={cn(
        'gap-0 rounded-lg border bg-popover text-xs text-popover-foreground shadow-md',
        selected && 'ring-3 ring-ring/50',
      )}
      onContextMenu={suppressContextMenu}
    >
      <div className="flex items-center justify-between gap-4 border-b py-1 pr-1 pl-3">
        <span className="font-medium whitespace-nowrap">
          {`${label} routing table`}
        </span>

        <TabsList className="nodrag ml-auto group-data-horizontal/tabs:h-6">
          <TabsTrigger
            value={METRIC.WEIGHT}
            className="text-xs"
          >
            By weight
          </TabsTrigger>

          <TabsTrigger
            value={METRIC.HOPS}
            className="text-xs"
          >
            By hops
          </TabsTrigger>
        </TabsList>

        <Button
          variant="ghost"
          size="icon-xs"
          className="nodrag"
          aria-label={`Close ${label} routing table`}
          onClick={() => void deleteElements({ nodes: [{ id }] })}
        >
          <X />
        </Button>
      </div>

      <TabsContent
        value={metric}
        className="text-xs"
      >
        {table?.size && transits.length ? (
          <div className="nowheel max-h-80 overflow-y-auto">
            <table className="w-full whitespace-nowrap">
              <thead className="sticky top-0 bg-popover text-muted-foreground">
                <tr>
                  <th className="px-3 py-1 text-left font-medium">
                    To \ via
                  </th>

                  {transits.map((transit) => (
                    <th
                      key={transit.id}
                      className="px-3 py-1 text-right font-medium"
                    >
                      {transit.label}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {[...table].map(([destination, costsByTransit]) => {
                  const cheapest = Math.min(...costsByTransit.values());

                  return (
                    <tr
                      key={destination.id}
                      className="border-t"
                    >
                      <th className="px-3 py-1 text-left font-medium">
                        {destination.label}
                      </th>

                      {transits.map((transit) => {
                        const cost = costsByTransit.get(transit)!;

                        return (
                          <td
                            key={transit.id}
                            className={cn(
                              'px-3 py-1 text-right font-mono',
                              cost === cheapest && Number.isFinite(cost)
                                ? 'font-semibold'
                                : 'text-muted-foreground',
                            )}
                          >
                            {Number.isFinite(cost) ? cost : '∞'}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="px-3 py-2 text-muted-foreground">
            {getPlaceholder(isDisabled, session !== null)}
          </p>
        )}
      </TabsContent>
    </Tabs>
  );
});
