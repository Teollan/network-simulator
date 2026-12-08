import { AsideSection } from '@netsim/frontend/components/editor/aside/AsideSection';
import { TraceEventList } from '@netsim/frontend/components/editor/aside/tabs/trace/TraceEventList';
import { useTraceStore } from '@netsim/frontend/stores/useTraceStore';

export const TraceTab = () => {
  const {
    events,
    seed,
  } = useTraceStore();

  return (
    <AsideSection
      title="Trace"
      description="Events recorded during the last run."
      className="min-h-0 flex-1"
    >
      {seed !== null && (
        <p className="text-xs text-muted-foreground">
          {`seed ${seed}`}
        </p>
      )}

      <TraceEventList events={events} />
    </AsideSection>
  );
};
