import { zodResolver } from '@hookform/resolvers/zod';
import { Power } from 'lucide-react';
import {
  Controller,
  useForm,
} from 'react-hook-form';
import { AsideSection } from '@netsim/frontend/components/editor/aside/AsideSection';
import { FieldError } from '@netsim/frontend/components/ui/form/FieldError';
import { toOptionalNumber } from '@netsim/frontend/components/editor/aside/toOptionalNumber';
import { Button } from '@netsim/frontend/components/ui/Button';
import { Input } from '@netsim/frontend/components/ui/Input';
import { Label } from '@netsim/frontend/components/ui/Label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@netsim/frontend/components/ui/Select';
import {
  STACK,
  STACK_LABEL,
  type StackKind,
} from '@netsim/core/protocol/ProtocolStack.constants';
import {
  ROUTING_POLICY,
  ROUTING_POLICY_LABEL,
  type RoutingPolicyKind,
} from '@netsim/core/routing/routing.constants';
import {
  simulationConfigSchema,
  type SimulationConfig,
} from '@netsim/core/simulation/simulationConfig.schema';
import { useTopologyStore } from '@netsim/frontend/stores/topology/useTopologyStore';
import { useSimulationStore } from '@netsim/frontend/stores/useSimulationStore';
import { DEFAULT_RETRANSMISSION_TIMEOUT } from '@netsim/core/simulation/simulation.constants';

const STACK_IDS = Object.values(STACK) as StackKind[];
const ROUTING_POLICY_IDS = Object.values(ROUTING_POLICY) as RoutingPolicyKind[];

export const SimulationTab = () => {
  const {
    simulationConfig,
    setSimulationConfig,
    initSimulation,
  } = useSimulationStore();

  const { layout: networkLayout } = useTopologyStore();

  const {
    control,
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<SimulationConfig>({
    resolver: zodResolver(simulationConfigSchema),
    defaultValues: simulationConfig,
    mode: 'onChange',
  });

  const onSubmit = (config: SimulationConfig) => {
    setSimulationConfig(config);
    initSimulation();
  };

  return (
    <AsideSection
      title="Simulation"
      description="Routing policy, traffic and the run controls."
    >
      <form
        className="flex flex-col gap-3"
        noValidate
        onSubmit={handleSubmit(onSubmit)}
      >
        <div className="flex flex-col gap-2">
          <Label htmlFor="simulation-seed">
            Seed
          </Label>

          <Input
            id="simulation-seed"
            type="number"
            min={0}
            step={1}
            placeholder="Random"
            aria-invalid={!!errors.seed}
            aria-describedby="simulation-seed-error"
            {...register('seed', { setValueAs: toOptionalNumber })}
          />

          <FieldError
            id="simulation-seed-error"
            error={errors.seed}
          />
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="protocol-stack">
            Protocol stack
          </Label>

          <Controller
            name="stackId"
            control={control}
            render={({ field }) => (
              <Select
                value={field.value}
                onValueChange={field.onChange}
              >
                <SelectTrigger
                  id="protocol-stack"
                  className="w-full"
                  onBlur={field.onBlur}
                >
                  <SelectValue />
                </SelectTrigger>

                <SelectContent>
                  {STACK_IDS.map((stackId) => (
                    <SelectItem
                      key={stackId}
                      value={stackId}
                    >
                      {STACK_LABEL[stackId]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />

          <FieldError
            id="protocol-stack-error"
            error={errors.stackId}
          />
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="routing-policy">
            Routing policy
          </Label>

          <Controller
            name="routingPolicyId"
            control={control}
            render={({ field }) => (
              <Select
                value={field.value}
                onValueChange={field.onChange}
              >
                <SelectTrigger
                  id="routing-policy"
                  className="w-full"
                  onBlur={field.onBlur}
                >
                  <SelectValue />
                </SelectTrigger>

                <SelectContent>
                  {ROUTING_POLICY_IDS.map((policyId) => (
                    <SelectItem
                      key={policyId}
                      value={policyId}
                    >
                      {ROUTING_POLICY_LABEL[policyId]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />

          <FieldError
            id="routing-policy-error"
            error={errors.routingPolicyId}
          />
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="run-until">
            Run until, ms
          </Label>

          <Input
            id="run-until"
            type="number"
            min={0}
            step="any"
            aria-invalid={!!errors.runUntil}
            aria-describedby="run-until-error"
            {...register('runUntil', { valueAsNumber: true })}
          />

          <FieldError
            id="run-until-error"
            error={errors.runUntil}
          />
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="max-packet-size">
            MTU, bytes
          </Label>

          <Input
            id="max-packet-size"
            type="number"
            min={1}
            step={1}
            aria-invalid={!!errors.maxPacketSize}
            aria-describedby="max-packet-size-error"
            {...register('maxPacketSize', { valueAsNumber: true })}
          />

          <FieldError
            id="max-packet-size-error"
            error={errors.maxPacketSize}
          />
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="max-hops">
            TTL, hops
          </Label>

          <Input
            id="max-hops"
            type="number"
            min={1}
            step={1}
            aria-invalid={!!errors.maxHops}
            aria-describedby="max-hops-error"
            {...register('maxHops', { valueAsNumber: true })}
          />

          <FieldError
            id="max-hops-error"
            error={errors.maxHops}
          />
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="retransmission-timeout">
            TCP retransmission timeout, ms
          </Label>

          <Input
            id="retransmission-timeout"
            type="number"
            min={0}
            step="any"
            placeholder={String(DEFAULT_RETRANSMISSION_TIMEOUT)}
            aria-invalid={!!errors.retransmissionTimeout}
            aria-describedby="retransmission-timeout-error"
            {...register('retransmissionTimeout', { setValueAs: toOptionalNumber })}
          />

          <FieldError
            id="retransmission-timeout-error"
            error={errors.retransmissionTimeout}
          />
        </div>

        <Button
          type="submit"
          disabled={!networkLayout}
        >
          <Power />
          Init
        </Button>
      </form>
    </AsideSection>
  );
};
