import {
  describe,
  expect,
  it,
} from 'vitest';
import { LAYER } from '@netsim/core/protocol/Layer';
import { TRANSPORT_PROTOCOL } from '@netsim/core/protocol/transport/TransportData';
import { MessageReporter } from '@netsim/core/reporting/impls/MessageReporter/MessageReporter';
import { TraceReporter } from '@netsim/core/reporting/impls/TraceReporter/TraceReporter';
import { runSingleLink } from '@netsim/core/testing/runSingleLink';
import { SIMULATION_EVENT } from '@netsim/core/simulation/events/SimulationEvent';

describe('MessageReporter', () => {
  it('should record when a message was sent and delivered', () => {
    const messages = new MessageReporter();
    const trace = new TraceReporter();

    runSingleLink({
      transport: TRANSPORT_PROTOCOL.TCP,
      size: 1024,
      observers: [messages, trace],
    });

    const [received] = trace.report().filter((event) => (
      event.kind === SIMULATION_EVENT.INDICATION && event.data.protocol.layer === LAYER.APPLICATION
    ));

    expect(messages.report()).toEqual([{
      id: '1::1',
      source: 'A',
      destination: 'B',
      size: 1024,
      sentAt: 0,
      deliveredAt: received.time,
    }]);
  });

  it('should leave a message that never arrived undelivered', () => {
    const messages = new MessageReporter();

    runSingleLink({
      transport: TRANSPORT_PROTOCOL.UDP,
      size: 32,
      bitErrorRate: 1,
      observers: [messages],
    });

    expect(messages.report()).toEqual([
      expect.objectContaining({
        id: '1::1',
        deliveredAt: null,
      }),
    ]);
  });
});
