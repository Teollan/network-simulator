import { zodResolver } from '@hookform/resolvers/zod';
import {
  Plus,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { AsideSection } from '@netsim/frontend/components/editor/aside/AsideSection';
import { FieldError } from '@netsim/frontend/components/ui/form/FieldError';
import { toOptionalNumber } from '@netsim/frontend/components/editor/aside/toOptionalNumber';
import { keyOf } from '@netsim/frontend/components/editor/aside/tabs/topology/keyOf';
import { TopologyRuleCard } from '@netsim/frontend/components/editor/aside/tabs/topology/TopologyRuleCard';
import { TopologyRuleDialog } from '@netsim/frontend/components/editor/aside/tabs/topology/TopologyRuleDialog';
import {
  makeDefaultFormValues,
  toFormValues,
} from '@netsim/frontend/components/editor/aside/tabs/topology/topologyRuleForm';
import { Accordion } from '@netsim/frontend/components/ui/Accordion';
import { Button } from '@netsim/frontend/components/ui/Button';
import { Input } from '@netsim/frontend/components/ui/Input';
import { Label } from '@netsim/frontend/components/ui/Label';
import {
  TOPOLOGY_BUILDER_ACTION as ACTION,
  type TopologyBuilderAction,
} from '@netsim/core/network/builder/TopologySpec';
import { NODE_TYPE } from '@netsim/core/network/node/Node.constants';
import type { Layout } from '@netsim/frontend/stores/topology/topology-store.typedefs';
import { useTopologyStore } from '@netsim/frontend/stores/topology/useTopologyStore';

const networkFormSchema = z.object({
  seed: z.int('Must be a whole number').nonnegative('Must not be negative').optional(),
});

type NetworkForm = z.infer<typeof networkFormSchema>;

type DialogTarget = number | 'new' | null;

const regionLabelsOf = (actions: TopologyBuilderAction[]): string[] => actions.flatMap((action) => (
  action.kind === ACTION.CREATE_REGION ? [action.options.label] : []
));

const summarize = (layout: Layout | null) => {
  const nodes = layout?.topology.getNodes() ?? [];
  const linkCount = layout?.topology.getLinks().length ?? 0;

  return {
    routerCount: nodes.filter(({ type }) => type === NODE_TYPE.ROUTER).length,
    workstationCount: nodes.filter(({ type }) => type === NODE_TYPE.WORKSTATION).length,
    linkCount,
    actualDegree: nodes.length ? (2 * linkCount) / nodes.length : 0,
  };
};

export const TopologyTab = () => {
  const {
    spec,
    layout,
    isGenerating,
    setSpec,
    addAction,
    updateAction,
    removeAction,
    moveAction,
    resetActions,
    generateTopology,
  } = useTopologyStore();

  const [dialogTarget, setDialogTarget] = useState<DialogTarget>(null);
  const [lastTarget, setLastTarget] = useState<number | 'new'>('new');

  const regions = regionLabelsOf(spec.actions);
  const editedAction = lastTarget === 'new' ? null : spec.actions.at(lastTarget) ?? null;

  const takenRegions = regionLabelsOf(spec.actions.filter((action) => action !== editedAction));

  const openDialog = (target: number | 'new') => {
    setLastTarget(target);
    setDialogTarget(target);
  };

  const onRuleSubmit = (action: TopologyBuilderAction) => {
    if (lastTarget === 'new') {
      addAction(action);
    } else {
      updateAction(lastTarget, action);
    }

    setDialogTarget(null);
  };

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<NetworkForm>({
    resolver: zodResolver(networkFormSchema),
    defaultValues: { seed: spec.seed },
    mode: 'onChange',
  });

  const onSubmit = ({ seed }: NetworkForm) => {
    setSpec({ seed });
    void generateTopology();
  };

  const {
    routerCount,
    workstationCount,
    linkCount,
    actualDegree,
  } = summarize(layout);

  return (
    <AsideSection
      title="Topology"
      description="Builder rules, applied top to bottom on Generate."
    >
      {spec.actions.length === 0 && (
        <p className="text-xs text-muted-foreground">
          No rules yet. Start with a region.
        </p>
      )}

      <Accordion
        type="multiple"
        className="flex flex-col gap-2"
      >
        {spec.actions.map((action, idx) => (
          <TopologyRuleCard
            key={keyOf(action)}
            value={`${keyOf(action)}`}
            action={action}
            position={idx + 1}
            isFirst={idx === 0}
            isLast={idx === spec.actions.length - 1}
            onEdit={() => openDialog(idx)}
            onDelete={() => removeAction(idx)}
            onMoveUp={() => moveAction(idx, -1)}
            onMoveDown={() => moveAction(idx, 1)}
          />
        ))}
      </Accordion>

      <div className="flex gap-2">
        <Button
          type="button"
          variant="outline"
          className="flex-1"
          onClick={() => openDialog('new')}
        >
          <Plus />
          Add rule
        </Button>

        <Button
          type="button"
          variant="ghost"
          onClick={resetActions}
        >
          <RotateCcw />
          Reset
        </Button>
      </div>

      <TopologyRuleDialog
        open={dialogTarget !== null}
        title={lastTarget === 'new' ? 'Add rule' : 'Edit rule'}
        regions={regions}
        takenRegions={takenRegions}
        defaultValues={
          editedAction
            ? toFormValues(editedAction, regions)
            : makeDefaultFormValues(regions)
        }
        onOpenChange={(open) => !open && setDialogTarget(null)}
        onSubmit={onRuleSubmit}
      />

      <form
        className="flex flex-col gap-3"
        noValidate
        onSubmit={handleSubmit(onSubmit)}
      >
        <div className="flex flex-col gap-2">
          <Label htmlFor="network-seed">
            Seed
          </Label>

          <Input
            id="network-seed"
            type="number"
            min={0}
            step={1}
            placeholder="Random"
            aria-invalid={!!errors.seed}
            aria-describedby="network-seed-error"
            {...register('seed', { setValueAs: toOptionalNumber })}
          />

          <FieldError
            id="network-seed-error"
            error={errors.seed}
          />
        </div>

        <Button
          type="submit"
          disabled={isGenerating}
        >
          <RefreshCw />
          Generate
        </Button>
      </form>

      <p className="text-xs text-muted-foreground">
        {`${routerCount} routers · ${workstationCount} workstations · ${linkCount} links · degree ${actualDegree.toFixed(2)}`}
      </p>

      {layout && (
        <p className="text-xs text-muted-foreground">
          {`seed ${layout.seed}`}
        </p>
      )}
    </AsideSection>
  );
};
