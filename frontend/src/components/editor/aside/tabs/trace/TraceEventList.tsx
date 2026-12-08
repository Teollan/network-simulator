import { useMemo } from 'react';
import {
  List,
  type RowComponentProps,
} from 'react-window';
import { describeEvent } from '@netsim/frontend/components/editor/aside/tabs/trace/describeEvent';
import {
  TraceDescription,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from '@netsim/frontend/components/ui/Trace';
import type { SimulationEvent } from '@netsim/core/simulation/events/SimulationEvent';
import { useNetworkStore } from '@netsim/frontend/stores/useNetworkStore';

const ROW_HEIGHT = 28; // px
const OVERSCAN = 20; // rows

interface TraceRowProps {
  events: SimulationEvent[];
  getLabel: (nodeId: number) => string;
}

const TraceEventRow = ({
  index,
  style,
  ariaAttributes,
  events,
  getLabel,
}: RowComponentProps<TraceRowProps>) => {
  const event = events[index];
  const {
    icon: Icon,
    title,
    isError,
  } = describeEvent(event, getLabel);

  return (
    <TraceLine
      {...ariaAttributes}
      status={isError ? 'error' : undefined}
      style={style}
    >
      <TraceDescription className="w-14 text-right font-mono text-xs">
        {event.time.toFixed(2)}
      </TraceDescription>

      <TraceIcon>
        <Icon />
      </TraceIcon>

      <TraceTitle>
        {title}
      </TraceTitle>
    </TraceLine>
  );
};

interface TraceEventListProps {
  events: SimulationEvent[];
}

export const TraceEventList = ({ events }: TraceEventListProps) => {
  const { networkLayout } = useNetworkStore();

  const labelsById = useMemo(() => new Map(
    networkLayout?.network.getNodes().map(({ id, label }) => [id, label]),
  ), [networkLayout]);

  const getLabel = (nodeId: number) => labelsById.get(nodeId) ?? `#${nodeId}`;

  if (!events.length) {
    return (
      <p className="text-sm text-muted-foreground">
        No events yet. Run a simulation to record a trace.
      </p>
    );
  }

  return (
    <List
      className="min-h-0 flex-1"
      rowComponent={TraceEventRow}
      rowCount={events.length}
      rowHeight={ROW_HEIGHT}
      rowProps={{
        events,
        getLabel,
      }}
      overscanCount={OVERSCAN}
    />
  );
};
