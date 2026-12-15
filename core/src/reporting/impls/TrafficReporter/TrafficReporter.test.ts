import {
  describe,
  expect,
  it,
} from 'vitest';
import { getLapbFrameLength } from '@netsim/core/protocol/data-link/impl/LAPB/LAPB.helpers';
import { X25_HEADER_LENGTH } from '@netsim/core/protocol/network/impl/X.25/X25.constants';
import { STACK } from '@netsim/core/protocol/ProtocolStack.constants';
import { TCP_HEADER_LENGTH } from '@netsim/core/protocol/transport/impl/TCP/TCP.constants';
import { UDP_HEADER_LENGTH } from '@netsim/core/protocol/transport/impl/UDP/UDP.constants';
import { TrafficReporter } from '@netsim/core/reporting/impls/TrafficReporter/TrafficReporter';
import {
  MSS,
  MTU,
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
      stack: STACK.TCP_IPV4,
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
      stack: STACK.TCP_IPV4,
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
      stack: STACK.UDP_IPV4,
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

  describe('with TCP over X.25 and LAPB on a clean line', () => {
    const SIZE = 1024;
    const X25_MSS = MTU - X25_HEADER_LENGTH - TCP_HEADER_LENGTH; // 105 B
    const HEADERS = X25_HEADER_LENGTH + TCP_HEADER_LENGTH; // 23 B
    const SEGMENTS = Math.ceil(SIZE / X25_MSS); // 10
    const CONTROL_PACKETS = 3 + SEGMENTS;
    // Call Request, with the address block and a route of just the caller, and Call Accepted
    const CALL_SET_UP_BYTES = (X25_HEADER_LENGTH + 3 + 1 + 1) + X25_HEADER_LENGTH;

    const traffic = new TrafficReporter();

    runSingleLink({
      stack: STACK.TCP_X25,
      size: SIZE,
      observers: [traffic],
    });

    const report = traffic.report();

    it('should count what TCP handed X.25, headers included', () => {
      expect(report.originated).toEqual({
        data: {
          packets: SEGMENTS,
          bytes: SEGMENTS * HEADERS + SIZE,
        },
        control: {
          packets: CONTROL_PACKETS,
          bytes: CONTROL_PACKETS * HEADERS,
        },
        link: {
          packets: 0,
          bytes: 0,
        },
      });
    });

    it('should deliver every packet over a clean line', () => {
      expect(report.delivered).toBe(SEGMENTS + CONTROL_PACKETS);
    });

    it('should see the call set-up cross the line as control, on top of TCP\'s own', () => {
      expect(report.transmitted.data).toEqual(report.originated.data);
      expect(report.transmitted.control).toEqual({
        packets: CONTROL_PACKETS + 2,
        bytes: CONTROL_PACKETS * HEADERS + CALL_SET_UP_BYTES,
      });
    });

    it('should count LAPB\'s frames without a packet as link traffic, by their frame size', () => {
      const { link } = report.transmitted;

      expect(link.packets).toBeGreaterThanOrEqual(2); // SABM and UA at least
      expect(link.bytes).toBe(link.packets * getLapbFrameLength(0));
    });

    it('should split the bytes into the payload and everything spent on carrying it', () => {
      expect(report.informationBytes).toBe(SIZE);
      expect(report.serviceBytes).toBe((SEGMENTS + CONTROL_PACKETS) * HEADERS);
    });
  });

  describe('with UDP over X.25 and LAPB', () => {
    const SIZE = 32;

    const traffic = new TrafficReporter();

    runSingleLink({
      stack: STACK.UDP_X25,
      size: SIZE,
      observers: [traffic],
    });

    it('should count a single data packet, the call set-up as control and the rest as link traffic', () => {
      const report = traffic.report();

      expect(report.originated.data).toEqual({
        packets: 1,
        bytes: X25_HEADER_LENGTH + UDP_HEADER_LENGTH + SIZE,
      });
      expect(report.originated.control.packets).toBe(0);
      expect(report.transmitted.control.packets).toBe(2);
      expect(report.transmitted.link.packets).toBeGreaterThan(0);
      expect(report.delivered).toBe(1);
    });
  });
});
