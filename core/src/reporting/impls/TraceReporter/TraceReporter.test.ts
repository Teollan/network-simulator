import {
  describe,
  expect,
  it,
} from 'vitest';
import { TRANSPORT_PROTOCOL } from '@netsim/core/protocol/transport/TransportData';
import { TraceReporter } from '@netsim/core/reporting/impls/TraceReporter/TraceReporter';
import { runSingleLink } from '@netsim/core/testing/runSingleLink';

describe('TraceReporter', () => {
  it('should record every event that happened, in order', () => {
    const trace = new TraceReporter();

    const simulation = runSingleLink({
      transport: TRANSPORT_PROTOCOL.TCP,
      size: 1024,
      observers: [trace],
    });

    const events = trace.report();

    expect(events).toHaveLength(simulation.eventCount);
    expect(events.every((event, idx) => idx === 0 || events[idx - 1].time <= event.time)).toBe(true);
  });
});
