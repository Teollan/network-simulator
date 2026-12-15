import type { Ethernet2Frame } from '@netsim/core/protocol/data-link/impl/Ethernet2/Ethernet2.frame';
import { LAYER } from '@netsim/core/protocol/Layer';
import { IPV4_HEADER_LENGTH } from '@netsim/core/protocol/network/impl/IPv4/IPv4.constants';
import type { IPv4Packet } from '@netsim/core/protocol/network/impl/IPv4/IPv4.packet';
import type { IPv4UpperBoundary } from '@netsim/core/protocol/network/impl/IPv4/IPv4.services';
import { SEGMENT_KIND } from '@netsim/core/protocol/transport/impl/TCP/TCP.constants';
import { classifySegment } from '@netsim/core/protocol/transport/impl/TCP/TCP.helpers';
import type { TcpSegment } from '@netsim/core/protocol/transport/impl/TCP/TCP.segment';
import { TRANSPORT_PROTOCOL } from '@netsim/core/protocol/transport/TransportData';
import {
  classifyTransportData,
  getPayloadLength,
  TRAFFIC_CLASS,
  type TrafficClass,
} from '@netsim/core/reporting/impls/TrafficReporter/classifyTransportData';
import type { Reporter } from '@netsim/core/reporting/Reporter';
import {
  SIMULATION_EVENT,
  type SimulationEvent,
} from '@netsim/core/simulation/events/SimulationEvent';

export interface Tally {
  packets: number;
  bytes: number; // bytes, including headers
}

export type TallyByClass = Record<TrafficClass, Tally>;

export interface TrafficReport {
  // packets put into the network by their source, retransmissions included
  originated: TallyByClass;
  // the same, counted once per link they crossed: what the links actually carried
  transmitted: TallyByClass;
  // of the originated bytes: application payload sent for the first time vs everything else
  // (headers, control packets and every retransmitted copy)
  informationBytes: number;
  serviceBytes: number;
  retransmissions: number;
  // whole packets a source sent again, already part of serviceBytes
  retransmittedBytes: number;
  // packets that reached their destination, of either class
  delivered: number;
}

const makeTallies = (): TallyByClass => ({
  [TRAFFIC_CLASS.DATA]: {
    packets: 0,
    bytes: 0,
  },
  [TRAFFIC_CLASS.CONTROL]: {
    packets: 0,
    bytes: 0,
  },
});

const copyTallies = (tallies: TallyByClass): TallyByClass => ({
  [TRAFFIC_CLASS.DATA]: { ...tallies[TRAFFIC_CLASS.DATA] },
  [TRAFFIC_CLASS.CONTROL]: { ...tallies[TRAFFIC_CLASS.CONTROL] },
});

export class TrafficReporter implements Reporter<TrafficReport> {
  private readonly originated = makeTallies();
  private readonly transmitted = makeTallies();
  private informationBytes = 0;
  private serviceBytes = 0;
  private retransmissions = 0;
  private retransmittedBytes = 0;
  private delivered = 0;

  // what each source has already sent, to tell a retransmitted copy from the original
  private readonly sentOnce = new Set<string>();

  onEvent(event: SimulationEvent) {
    switch (event.kind) {
      // a source's transport handing a segment or datagram to IPv4
      case SIMULATION_EVENT.REQUEST: {
        const { protocol, request } = event.data;

        if (protocol.layer === LAYER.NETWORK && protocol.above) {
          const { data, context } = request as IPv4UpperBoundary['request'];

          this.countOriginated(protocol.above.id, data, IPV4_HEADER_LENGTH + context.length);
        }
        break;
      }

      // IPv4 handing a packet that reached its destination up to the transport
      case SIMULATION_EVENT.INDICATION:
        if (event.data.protocol.layer === LAYER.TRANSPORT) {
          this.delivered++;
        }
        break;

      case SIMULATION_EVENT.PHYSICAL_TX_START: {
        const { data: packet } = event.data.transmission.frame as Ethernet2Frame<IPv4Packet>;

        this.count(this.transmitted, packet.protocol, packet.data, packet.length);
        break;
      }

      // only TCP sets timers at the transport layer, and only to retransmit
      case SIMULATION_EVENT.TIMER:
        if (event.data.protocol.layer === LAYER.TRANSPORT) {
          this.retransmissions++;
        }
        break;
    }
  }

  report(): TrafficReport {
    return {
      originated: copyTallies(this.originated),
      transmitted: copyTallies(this.transmitted),
      informationBytes: this.informationBytes,
      serviceBytes: this.serviceBytes,
      retransmissions: this.retransmissions,
      retransmittedBytes: this.retransmittedBytes,
      delivered: this.delivered,
    };
  }

  // length: bytes, the whole packet
  private countOriginated(transport: string, data: unknown, length: number) {
    this.count(this.originated, transport, data, length);

    if (this.isRetransmission(transport, data)) {
      this.retransmittedBytes += length;
      this.serviceBytes += length;

      return;
    }

    const payload = getPayloadLength(data);

    this.informationBytes += payload;
    this.serviceBytes += length - payload;
  }

  private isRetransmission(transport: string, data: unknown): boolean {
    if (transport !== TRANSPORT_PROTOCOL.TCP) {
      return false;
    }

    const segment = data as TcpSegment;
    const kind = classifySegment(segment);

    if (kind !== SEGMENT_KIND.SYN && kind !== SEGMENT_KIND.DATA) {
      return false;
    }

    const key = `${segment.source.id}>${segment.destination.id}:${kind}@${segment.sequence}`;

    if (this.sentOnce.has(key)) {
      return true;
    }

    this.sentOnce.add(key);

    return false;
  }

  private count(tallies: TallyByClass, transport: string, data: unknown, length: number) {
    const tally = tallies[classifyTransportData(transport, data)];

    tally.packets++;
    tally.bytes += length;
  }
}
