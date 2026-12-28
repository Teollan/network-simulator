import {
  Pencil,
  Trash2,
} from 'lucide-react';
import {
  describeTrafficGenerator,
  summarizeTrafficGenerator,
  type NodeLabelFn,
} from '@netsim/frontend/components/editor/aside/tabs/traffic/describeTrafficGenerator';
import {
  AccordionContent,
  AccordionHeader,
  AccordionItem,
  AccordionTrigger,
} from '@netsim/frontend/components/ui/Accordion';
import { Button } from '@netsim/frontend/components/ui/Button';
import type { TrafficGeneratorConfig } from '@netsim/core/traffic/generator/generator.typedefs';

interface TrafficGeneratorCardProps {
  config: TrafficGeneratorConfig;
  labelOf: NodeLabelFn;
  onEdit: () => void;
  onDelete: () => void;
}

export const TrafficGeneratorCard = ({
  config,
  labelOf,
  onEdit,
  onDelete,
}: TrafficGeneratorCardProps) => {
  const summary = summarizeTrafficGenerator(config);

  return (
    <AccordionItem value={`${config.id}`}>
      <AccordionHeader>
        <AccordionTrigger>
          <span className="truncate">
            {summary}
          </span>
        </AccordionTrigger>

        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={`Edit ${summary}`}
          onClick={onEdit}
        >
          <Pencil />
        </Button>

        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          className="text-destructive hover:text-destructive"
          aria-label={`Delete ${summary}`}
          onClick={onDelete}
        >
          <Trash2 />
        </Button>
      </AccordionHeader>

      <AccordionContent>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
          {describeTrafficGenerator(config, labelOf).map(({
            term,
            description,
          }, idx) => (
            <div
              key={idx}
              className="contents"
            >
              <dt className="text-muted-foreground">
                {term}
              </dt>

              <dd>
                {description}
              </dd>
            </div>
          ))}
        </dl>
      </AccordionContent>
    </AccordionItem>
  );
};
