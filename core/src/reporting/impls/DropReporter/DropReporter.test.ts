import {
  describe,
  expect,
  it,
} from 'vitest';
import { STACK } from '@netsim/core/protocol/ProtocolStack.constants';
import { DropReporter } from '@netsim/core/reporting/impls/DropReporter/DropReporter';
import { runSingleLink } from '@netsim/core/testing/runSingleLink';
import { PACKET_DROP_REASON } from '@netsim/core/simulation/events/SimulationEvent';

describe('DropReporter', () => {
  describe('with TCP over a lossy line', () => {
    const drops = new DropReporter();

    runSingleLink({
      stack: STACK.TCP_IPV4,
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
