import {
  describe,
  expect,
  it,
} from 'vitest';
import { TRANSPORT_PROTOCOL } from '@netsim/core/protocol/transport/TransportData';
import { TrafficReporter } from '@netsim/core/reporting/impls/TrafficReporter/TrafficReporter';
import {
  MSS,
  runSingleLink,
  TCP_PACKET_HEADERS,
  UDP_PACKET_HEADERS,
} from '@netsim/core/testing/runSingleLink';

describe('TrafficReporter', () => {
  describe('with TCP over a clean line', () => {
    const SIZE = 1024;
    const SEGMENTS = Math.ceil(SIZE / MSS); // 12
    // SYN, SYN-ACK, handshake ACK + one ACK per data segment
    const CONTROL_PACKETS = 3 + SEGMENTS;

    const traffic = new TrafficReporter();

    runSingleLink({
      transport: TRANSPORT_PROTOCOL.TCP,
      size: SIZE,
      observers: [traffic],
    });

    const report = traffic.report();

    it('should count one data packet per segment, headers included in the bytes', () => {
      expect(report.originated.data).toEqual({
        packets: SEGMENTS,
        bytes: SEGMENTS * TCP_PACKET_HEADERS + SIZE,
      });
    });

    it('should count the handshake and the ACKs as control packets', () => {
      expect(report.originated.control).toEqual({
        packets: CONTROL_PACKETS,
        bytes: CONTROL_PACKETS * TCP_PACKET_HEADERS,
      });
    });

    it('should split the bytes into the payload and everything spent on carrying it', () => {
      expect(report.informationBytes).toBe(SIZE);
      expect(report.serviceBytes).toBe((SEGMENTS + CONTROL_PACKETS) * TCP_PACKET_HEADERS);
    });

    it('should deliver every packet over a clean line', () => {
      expect(report.delivered).toBe(SEGMENTS + CONTROL_PACKETS);
    });

    it('should see every packet cross the single link once', () => {
      expect(report.transmitted).toEqual(report.originated);
    });

    it('should count no retransmissions', () => {
      expect(report.retransmissions).toBe(0);
      expect(report.retransmittedBytes).toBe(0);
    });
  });

  describe('with TCP over a lossy line', () => {
    const traffic = new TrafficReporter();

    runSingleLink({
      transport: TRANSPORT_PROTOCOL.TCP,
      size: 1024,
      bitErrorRate: 3e-4,
      observers: [traffic],
    });

    it('should count retransmissions, which put extra data or control packets into the network', () => {
      const report = traffic.report();

      expect(report.retransmissions).toBeGreaterThan(0);
      expect(report.originated.data.packets + report.originated.control.packets)
        .toBeGreaterThan(3 + 2 * Math.ceil(1024 / MSS));
    });

    it('should count every payload byte as information once, and the retransmitted copies as service', () => {
      const report = traffic.report();
      const originatedBytes = report.originated.data.bytes + report.originated.control.bytes;

      expect(report.retransmittedBytes).toBeGreaterThan(0);
      expect(report.informationBytes).toBe(1024);
      expect(report.serviceBytes).toBe(originatedBytes - 1024);
    });
  });

  describe('with UDP', () => {
    const SIZE = 32;

    const traffic = new TrafficReporter();

    runSingleLink({
      transport: TRANSPORT_PROTOCOL.UDP,
      size: SIZE,
      observers: [traffic],
    });

    it('should count a single data packet and no control traffic at all', () => {
      const report = traffic.report();

      expect(report.originated.data).toEqual({
        packets: 1,
        bytes: UDP_PACKET_HEADERS + SIZE,
      });
      expect(report.originated.control).toEqual({
        packets: 0,
        bytes: 0,
      });
      expect(report.serviceBytes).toBe(UDP_PACKET_HEADERS);
    });
  });
});
