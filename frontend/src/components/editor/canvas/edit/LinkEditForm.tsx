import { zodResolver } from '@hookform/resolvers/zod';
import {
  Controller,
  useForm,
} from 'react-hook-form';
import { z } from 'zod';
import {
  LINK_MEDIUM,
  LINK_TYPE,
  type Link,
  type LinkMedium,
  type LinkType,
  type UpdateLinkFields,
} from '@netsim/core/network/Link';
import { Button } from '@netsim/frontend/components/ui/Button';
import {
  DialogClose,
  DialogFooter,
} from '@netsim/frontend/components/ui/Dialog';
import { NumberField } from '@netsim/frontend/components/ui/form/NumberField';
import { Label } from '@netsim/frontend/components/ui/Label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@netsim/frontend/components/ui/Select';

const LINK_TYPE_LABEL: Record<LinkType, string> = {
  [LINK_TYPE.FULL_DUPLEX]: 'Full duplex',
  [LINK_TYPE.HALF_DUPLEX]: 'Half duplex',
};

const LINK_MEDIUM_LABEL: Record<LinkMedium, string> = {
  [LINK_MEDIUM.GROUND]: 'Ground',
  [LINK_MEDIUM.SATELLITE]: 'Satellite',
};

const LINK_TYPES = Object.keys(LINK_TYPE_LABEL) as LinkType[];
const LINK_MEDIA = Object.keys(LINK_MEDIUM_LABEL) as LinkMedium[];

const linkFormSchema = z.object({
  type: z.enum(LINK_TYPE),
  medium: z.enum(LINK_MEDIUM),
  weight: z.int('Must be a whole number').positive('Must be at least 1'),
  bitErrorRate: z.number('Must be a number').min(0, 'Must be within [0, 1]').max(1, 'Must be within [0, 1]'),
});

type LinkFormValues = z.input<typeof linkFormSchema>;
type LinkFormOutput = z.output<typeof linkFormSchema>;

interface LinkEditFormProps {
  link: Link;
  onSubmit: (fields: UpdateLinkFields) => void;
}

export const LinkEditForm = ({
  link,
  onSubmit,
}: LinkEditFormProps) => {
  const {
    control,
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LinkFormValues, unknown, LinkFormOutput>({
    resolver: zodResolver(linkFormSchema),
    defaultValues: {
      type: link.type,
      medium: link.medium,
      weight: link.weight,
      bitErrorRate: link.bitErrorRate,
    },
    mode: 'onChange',
  });

  const submit = (fields: LinkFormOutput) => onSubmit({
    id: link.id,
    ...fields,
  });

  return (
    <form
      className="flex flex-col gap-3"
      noValidate
      onSubmit={handleSubmit(submit)}
    >
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-2">
          <Label htmlFor="link-type">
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
                  id="link-type"
                  className="w-full"
                  onBlur={field.onBlur}
                >
                  <SelectValue />
                </SelectTrigger>

                <SelectContent>
                  {LINK_TYPES.map((linkType) => (
                    <SelectItem
                      key={linkType}
                      value={linkType}
                    >
                      {LINK_TYPE_LABEL[linkType]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="link-medium">
            Medium
          </Label>

          <Controller
            name="medium"
            control={control}
            render={({ field }) => (
              <Select
                value={field.value}
                onValueChange={field.onChange}
              >
                <SelectTrigger
                  id="link-medium"
                  className="w-full"
                  onBlur={field.onBlur}
                >
                  <SelectValue />
                </SelectTrigger>

                <SelectContent>
                  {LINK_MEDIA.map((medium) => (
                    <SelectItem
                      key={medium}
                      value={medium}
                    >
                      {LINK_MEDIUM_LABEL[medium]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <NumberField
          id="link-weight"
          label="Weight"
          min={1}
          step={1}
          error={errors.weight}
          registration={register('weight', { valueAsNumber: true })}
        />

        <NumberField
          id="link-bit-error-rate"
          label="Bit error rate"
          error={errors.bitErrorRate}
          registration={register('bitErrorRate', { valueAsNumber: true })}
        />
      </div>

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
