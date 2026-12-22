import { zodResolver } from '@hookform/resolvers/zod';
import {
  Controller,
  useForm,
} from 'react-hook-form';
import { z } from 'zod';
import { NODE_TYPE } from '@netsim/core/network/node/Node.constants';
import type { Node } from '@netsim/core/network/node/Node';
import type {
  NodeType,
  UpdateNodeFields,
} from '@netsim/core/network/node/Node.typedefs';
import { Button } from '@netsim/frontend/components/ui/Button';
import {
  DialogClose,
  DialogFooter,
} from '@netsim/frontend/components/ui/Dialog';
import { FieldError } from '@netsim/frontend/components/ui/form/FieldError';
import { NumberField } from '@netsim/frontend/components/ui/form/NumberField';
import { Input } from '@netsim/frontend/components/ui/Input';
import { Label } from '@netsim/frontend/components/ui/Label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@netsim/frontend/components/ui/Select';

const NODE_TYPE_LABEL: Record<NodeType, string> = {
  [NODE_TYPE.ROUTER]: 'Router',
  [NODE_TYPE.WORKSTATION]: 'Workstation',
};

const NODE_TYPES = Object.keys(NODE_TYPE_LABEL) as NodeType[];

const nodeFormSchema = z.object({
  label: z.string().trim().min(1, 'Must not be empty'),
  type: z.enum(NODE_TYPE),
  bufferSize: z.int('Must be a whole number').nonnegative('Must not be negative'),
});

type NodeFormValues = z.input<typeof nodeFormSchema>;
type NodeFormOutput = z.output<typeof nodeFormSchema>;

interface NodeEditFormProps {
  node: Node;
  onSubmit: (fields: UpdateNodeFields) => void;
}

export const NodeEditForm = ({
  node,
  onSubmit,
}: NodeEditFormProps) => {
  const {
    control,
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<NodeFormValues, unknown, NodeFormOutput>({
    resolver: zodResolver(nodeFormSchema),
    defaultValues: {
      label: node.label,
      type: node.type,
      bufferSize: node.bufferSize.default,
    },
    mode: 'onChange',
  });

  const submit = ({
    label,
    type,
    bufferSize,
  }: NodeFormOutput) => onSubmit({
    id: node.id,
    label,
    type,
    bufferSize: {
      ...node.bufferSize,
      default: bufferSize,
    },
  });

  return (
    <form
      className="flex flex-col gap-3"
      noValidate
      onSubmit={handleSubmit(submit)}
    >
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-2">
          <Label htmlFor="node-label">
            Label
          </Label>

          <Input
            id="node-label"
            aria-invalid={!!errors.label}
            aria-describedby="node-label-error"
            {...register('label')}
          />

          <FieldError
            id="node-label-error"
            error={errors.label}
          />
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="node-type">
            Type
          </Label>

          <Controller
            name="type"
            control={control}
            render={({ field }) => (
              <Select
                value={field.value}
                onValueChange={field.onChange}
              >
                <SelectTrigger
                  id="node-type"
                  className="w-full"
                  onBlur={field.onBlur}
                >
                  <SelectValue />
                </SelectTrigger>

                <SelectContent>
                  {NODE_TYPES.map((nodeType) => (
                    <SelectItem
                      key={nodeType}
                      value={nodeType}
                    >
                      {NODE_TYPE_LABEL[nodeType]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </div>
      </div>

      <NumberField
        id="node-buffer-size"
        label="Buffer size, frames per port"
        step={1}
        error={errors.bufferSize}
        registration={register('bufferSize', { valueAsNumber: true })}
      />

      <DialogFooter>
        <DialogClose asChild>
          <Button
            type="button"
            variant="outline"
          >
            Cancel
          </Button>
        </DialogClose>

        <Button type="submit">
          Save
        </Button>
      </DialogFooter>
    </form>
  );
};
