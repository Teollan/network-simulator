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

const ROW_HEIGHT = 28; // px
const OVERSCAN = 20; // rows

interface TraceRowProps {
  events: SimulationEvent[];
}

const TraceEventRow = ({
  index,
  style,
  ariaAttributes,
  events,
}: RowComponentProps<TraceRowProps>) => {
  const event = events[index];
  const {
    icon: Icon,
    title,
    isError,
  } = describeEvent(event);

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
      rowProps={{ events }}
      overscanCount={OVERSCAN}
    />
  );
};
