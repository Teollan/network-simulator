import { LINK_MEDIUM } from '@netsim/core/network/Link';

// Units: time in ms, sizes in bytes, bandwidth in bits per ms (= kbit/s)

export const DEFAULT_RUN_UNTIL = 10_000; // ms
export const DEFAULT_MAX_PACKET_SIZE = 128; // MTU, bytes
export const DEFAULT_MAX_HOPS = 64; // TTL

export const ROUTING_DELAY = 1;

// There is no RTT estimation, so TCP waits a fixed time before retransmitting:
// RFC 1122's original initial RTO, which covers a path with a couple of satellite hops
// (RFC 6298 lowers the initial RTO to 1 s, but only together with RTT estimation)
export const DEFAULT_RETRANSMISSION_TIMEOUT = 3_000; // ms

// There is no congestion control either, so TCP's send window stays at RFC 3390's initial window,
// min(4 * MSS, max(2 * MSS, 4380 B)): 4 segments for any MSS up to 1095 B
export const DEFAULT_TCP_WINDOW = 4; // segments

// LAPB's T1 has to outlast a frame's transmission, the round trip and the answer (§2.4.9.1): a 128 B frame takes up
// to ~26 ms on the slowest line, and the longest satellite hop ~83 ms each way, so 1 s leaves room on any line
export const DEFAULT_LAPB_T1 = 1_000; // ms

// Time for both ends of a half-duplex line to switch between transmit and receive
export const TURNAROUND_DELAY = 1; // ms

// bandwidth = BANDWIDTH_FACTOR / weight
export const BANDWIDTH_FACTOR = 1000; // bits per ms

export const LENGTH_PER_WEIGHT_BY_MEDIUM = {
  [LINK_MEDIUM.GROUND]: 100, // km of optical fiber
  [LINK_MEDIUM.SATELLITE]: 1000, // km, the whole way up to the satellite and back down
};

export const SIGNAL_SPEED_BY_MEDIUM = {
  [LINK_MEDIUM.GROUND]: 200, // km per ms, 0.67c in optical fiber
  [LINK_MEDIUM.SATELLITE]: 300, // km per ms, 1c in vacuum
};
