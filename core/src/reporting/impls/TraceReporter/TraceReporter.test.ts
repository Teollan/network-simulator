import {
  describe,
  expect,
  it,
} from 'vitest';
import { STACK } from '@netsim/core/protocol/ProtocolStack.constants';
import { TraceReporter } from '@netsim/core/reporting/impls/TraceReporter/TraceReporter';
import { runSingleLink } from '@netsim/core/testing/runSingleLink';

describe('TraceReporter', () => {
  it('should record every event that happened, in order', () => {
    const trace = new TraceReporter();

    const simulation = runSingleLink({
      stack: STACK.TCP_IPV4,
      size: 1024,
      observers: [trace],
    });

    const events = trace.report();

    expect(events).toHaveLength(simulation.eventCount);
    expect(events.every((event, idx) => idx === 0 || events[idx - 1].time <= event.time)).toBe(true);
  });
});
