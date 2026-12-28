import {
  Plus,
  RotateCcw,
} from 'lucide-react';
import {
  useCallback,
  useState,
} from 'react';
import { AsideSection } from '@netsim/frontend/components/editor/aside/AsideSection';
import { TrafficGeneratorCard } from '@netsim/frontend/components/editor/aside/tabs/traffic/TrafficGeneratorCard';
import { TrafficGeneratorDialog } from '@netsim/frontend/components/editor/aside/tabs/traffic/TrafficGeneratorDialog';
import {
  getNextGeneratorId,
  makeDefaultFormValues,
  toFormValues,
} from '@netsim/frontend/components/editor/aside/tabs/traffic/trafficGeneratorForm';
import { Accordion } from '@netsim/frontend/components/ui/Accordion';
import { Button } from '@netsim/frontend/components/ui/Button';
import { NODE_TYPE } from '@netsim/core/network/node/Node.constants';
import type { TrafficGeneratorConfig } from '@netsim/core/traffic/generator/generator.typedefs';
import { useTopologyStore } from '@netsim/frontend/stores/topology/useTopologyStore';
import { useTrafficStore } from '@netsim/frontend/stores/useTrafficStore';

type DialogTarget = TrafficGeneratorConfig | 'new' | null;

export const TrafficTab = () => {
  const { layout } = useTopologyStore();

  const {
    generators,
    addGenerator,
    updateGenerator,
    removeGenerator,
    resetGenerators,
  } = useTrafficStore();

  const [dialogTarget, setDialogTarget] = useState<DialogTarget>(null);
  const [lastTarget, setLastTarget] = useState<TrafficGeneratorConfig | 'new'>('new');

  const workstations = layout?.topology.getNodes({ type: NODE_TYPE.WORKSTATION }) ?? [];
  const labelById = new Map(workstations.map(({
    id,
    label,
  }) => [id, label]));
  const labelOf = (id: number) => labelById.get(id) ?? `#${id}`;

  const groups = workstations
    .map((workstation) => ({
      workstation,
      configs: generators.filter(({ sourceId }) => sourceId === workstation.id),
    }))
    .filter(({ configs }) => configs.length > 0);

  const openDialog = (target: TrafficGeneratorConfig | 'new') => {
    setLastTarget(target);
    setDialogTarget(target);
  };

  const onSubmit = (config: TrafficGeneratorConfig) => {
    if (lastTarget === 'new') {
      addGenerator(config);
    } else {
      updateGenerator(config);
    }

    setDialogTarget(null);
  };

  const onReset = useCallback(() => {
    if (layout) {
      resetGenerators(layout.topology);
    }
  }, [layout, resetGenerators]);

  const canAdd = workstations.length >= 2;

  return (
    <AsideSection
      title="Traffic"
      description="Message generators, grouped by source workstation."
    >
      {groups.length === 0 && (
        <p className="text-xs text-muted-foreground">
          No traffic yet. The simulation will have nothing to send.
        </p>
      )}

      {groups.map(({
        workstation,
        configs,
      }) => (
        <section
          key={workstation.id}
          className="flex flex-col gap-2"
        >
          <h3 className="text-xs font-medium text-muted-foreground">
            {workstation.label}
          </h3>

          <Accordion
            type="multiple"
            className="flex flex-col gap-2"
          >
            {configs.map((config) => (
              <TrafficGeneratorCard
                key={config.id}
                config={config}
                labelOf={labelOf}
                onEdit={() => openDialog(config)}
                onDelete={() => removeGenerator(config.id)}
              />
            ))}
          </Accordion>
        </section>
      ))}

      <div className="flex gap-2">
        <Button
          type="button"
          variant="outline"
          className="flex-1"
          disabled={!canAdd}
          onClick={() => openDialog('new')}
        >
          <Plus />
          Add traffic generator
        </Button>

        <Button
          type="button"
          variant="ghost"
          disabled={!layout}
          onClick={onReset}
        >
          <RotateCcw />
          Reset
        </Button>
      </div>

      <TrafficGeneratorDialog
        open={dialogTarget !== null}
        title={lastTarget === 'new' ? 'Add traffic generator' : 'Edit traffic generator'}
        workstations={workstations}
        defaultValues={
          lastTarget === 'new'
            ? makeDefaultFormValues({
              id: getNextGeneratorId(generators),
              sourceId: workstations.at(0)?.id ?? Number.NaN,
            })
            : toFormValues(lastTarget)
        }
        onOpenChange={(open) => !open && setDialogTarget(null)}
        onSubmit={onSubmit}
      />
    </AsideSection>
  );
};
