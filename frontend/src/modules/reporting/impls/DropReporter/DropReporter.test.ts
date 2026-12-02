import {
  describe,
  expect,
  it,
} from 'vitest';
import { TRANSPORT_PROTOCOL } from '@/modules/protocol/transport/TransportData';
import { DropReporter } from '@/modules/reporting/impls/DropReporter/DropReporter';
import { runSingleLink } from '@/modules/testing/runSingleLink';
import { PACKET_DROP_REASON } from '@/modules/simulation/events/SimulationEvent';

describe('DropReporter', () => {
  describe('with TCP over a lossy line', () => {
    const drops = new DropReporter();

    runSingleLink({
      transport: TRANSPORT_PROTOCOL.TCP,
      size: 1024,
      bitErrorRate: 3e-4,
      observers: [drops],
    });

    it('should put every loss down to corruption', () => {
      const report = drops.report();

      expect(report.total).toBeGreaterThan(0);
      expect(report.byReason[PACKET_DROP_REASON.CORRUPTED]).toBe(report.total);
    });
  });
});
