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

// Time for both ends of a half-duplex line to switch between transmit and receive
export const TURNAROUND_DELAY = 1; // ms

// bandwidth = BANDWIDTH_FACTOR / weight, so the weight pool {3 .. 25}
// maps to 333 .. 40 kbit/s: a 128 B packet takes ~3 .. 26 ms to transmit,
// the same order as ground propagation plus processing, so packet size matters
export const BANDWIDTH_FACTOR = 1000; // bits per ms

export const PROPAGATION_DELAY_BY_MEDIUM = {
  [LINK_MEDIUM.GROUND]: 1, // ms, ~200 km of cable
  [LINK_MEDIUM.SATELLITE]: 250, // ms, up to a geostationary satellite and back down
};
