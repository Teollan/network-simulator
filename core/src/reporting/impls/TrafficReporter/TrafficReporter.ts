import type { Ethernet2Frame } from '@netsim/core/protocol/data-link/impl/Ethernet2/Ethernet2.frame';
import { LAPB_FRAME } from '@netsim/core/protocol/data-link/impl/LAPB/LAPB.constants';
import type { LapbFrame } from '@netsim/core/protocol/data-link/impl/LAPB/LAPB.frame';
import { getLapbFrameLength } from '@netsim/core/protocol/data-link/impl/LAPB/LAPB.helpers';
import { LAYER } from '@netsim/core/protocol/Layer';
import { IPV4_HEADER_LENGTH } from '@netsim/core/protocol/network/impl/IPv4/IPv4.constants';
import type { IPv4Packet } from '@netsim/core/protocol/network/impl/IPv4/IPv4.packet';
import type { IPv4UpperBoundary } from '@netsim/core/protocol/network/impl/IPv4/IPv4.services';
import {
  PTI,
  PTI_MASK,
  X25_HEADER_LENGTH,
} from '@netsim/core/protocol/network/impl/X.25/X25.constants';
import type { X25Packet } from '@netsim/core/protocol/network/impl/X.25/X25.packet';
import type { Transmission } from '@netsim/core/protocol/physical/impl/SimulationPhysicalProtocol/SimulationPhysicalProtocol.transmission';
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
  // packets the sources' transports handed the network, retransmissions included
  originated: TallyByClass;
  // every packet, counted once per link it crossed: what the links actually carried, including the network's own
  // control packets (X.25 call set-up) and, as link traffic, the frames that carry no packet (bytes are the frame's)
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
  [TRAFFIC_CLASS.LINK]: {
    packets: 0,
    bytes: 0,
  },
});

const copyTallies = (tallies: TallyByClass): TallyByClass => ({
  [TRAFFIC_CLASS.DATA]: { ...tallies[TRAFFIC_CLASS.DATA] },
  [TRAFFIC_CLASS.CONTROL]: { ...tallies[TRAFFIC_CLASS.CONTROL] },
  [TRAFFIC_CLASS.LINK]: { ...tallies[TRAFFIC_CLASS.LINK] },
});

const NETWORK_HEADER_LENGTH: Record<string, number> = {
  'network::ipv4': IPV4_HEADER_LENGTH,
  'network::x25': X25_HEADER_LENGTH,
};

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

          this.countOriginated(protocol.above.id, data, NETWORK_HEADER_LENGTH[protocol.id] + context.length);
        }
        break;
      }

      // IPv4 handing a packet that reached its destination up to the transport
      case SIMULATION_EVENT.INDICATION:
        if (event.data.protocol.layer === LAYER.TRANSPORT) {
          this.delivered++;
        }
        break;

      case SIMULATION_EVENT.PHYSICAL_TX_START:
        this.countTransmitted(event.data.transmission);
        break;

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

  // the data link that put the frame on the line tells how to read it
  private countTransmitted(transmission: Transmission) {
    const dataLink = transmission.sender.above;
    // one stack per simulation: the transport is the one above the data link's network
    const transport = dataLink?.above?.above?.id ?? '';

    switch (dataLink?.id) {
      case 'data_link::ethernet2': {
        const { data: packet } = transmission.frame as Ethernet2Frame<IPv4Packet>;

        this.count(this.transmitted, packet.protocol, packet.data, packet.length);
        break;
      }

      case 'data_link::lapb': {
        const frame = transmission.frame as LapbFrame<X25Packet>;

        if (frame.type !== LAPB_FRAME.I || !frame.data) {
          this.tally(this.transmitted, TRAFFIC_CLASS.LINK, transmission.length);
          break;
        }

        const packet = frame.data;
        const length = transmission.length - getLapbFrameLength(0);

        if ((packet.pti & PTI_MASK.DATA) === PTI.DATA) {
          this.count(this.transmitted, transport, packet.data, length);
        } else {
          this.tally(this.transmitted, TRAFFIC_CLASS.CONTROL, length);
        }
        break;
      }

      default:
        this.tally(this.transmitted, TRAFFIC_CLASS.LINK, transmission.length);
    }
  }

  private count(tallies: TallyByClass, transport: string, data: unknown, length: number) {
    this.tally(tallies, classifyTransportData(transport, data), length);
  }

  private tally(tallies: TallyByClass, trafficClass: TrafficClass, length: number) {
    const tally = tallies[trafficClass];

    tally.packets++;
    tally.bytes += length;
  }
}
