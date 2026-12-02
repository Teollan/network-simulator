import {
  describe,
  expect,
  it,
} from 'vitest';
import { TRANSPORT_PROTOCOL } from '@/modules/protocol/transport/TransportData';
import { MessageReporter } from '@/modules/reporting/impls/MessageReporter/MessageReporter';
import { runSingleLink } from '@/modules/testing/runSingleLink';
import { SIMULATION_EVENT } from '@/modules/simulation/events/SimulationEvent';

describe('MessageReporter', () => {
  it('should record when a message was sent and delivered', () => {
    const messages = new MessageReporter();

    const simulation = runSingleLink({
      transport: TRANSPORT_PROTOCOL.TCP,
      size: 1024,
      observers: [messages],
    });

    const [received] = simulation.trace.filter((event) => event.kind === SIMULATION_EVENT.APPLICATION_RECEIVE);

    expect(messages.report()).toEqual([{
      id: 1,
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
        id: 1,
        deliveredAt: null,
      }),
    ]);
  });
});
