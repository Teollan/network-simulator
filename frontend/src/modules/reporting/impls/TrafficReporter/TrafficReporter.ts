import type { NetworkData } from '@/modules/protocol/network/NetworkData';
import {
  classifySegment,
  SEGMENT_KIND,
} from '@/modules/protocol/transport/impl/TCP/TcpSegment';
import { TRANSPORT_PROTOCOL } from '@/modules/protocol/transport/TransportData';
import {
  classifyTransportData,
  getPayloadLength,
  TRAFFIC_CLASS,
  type TrafficClass,
} from '@/modules/reporting/impls/TrafficReporter/classifyTransportData';
import type { Reporter } from '@/modules/reporting/Reporter';
import {
  SIMULATION_EVENT,
  type SimulationEvent,
} from '@/modules/simulation/events/SimulationEvent';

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
      case SIMULATION_EVENT.NETWORK_ROUTE:
        if (!event.data.previous && event.data.data.source === event.data.host) {
          this.countOriginated(event.data.data);
        }
        break;

      case SIMULATION_EVENT.NETWORK_RECEIVE:
        if (event.data.data.destination === event.data.host) {
          this.delivered++;
        }
        break;

      case SIMULATION_EVENT.PHYSICAL_TX_START:
        this.count(this.transmitted, event.data.frame.data);
        break;

      case SIMULATION_EVENT.TRANSPORT_TIMEOUT:
        this.retransmissions++;
        break;
    }
  }

  report(): TrafficReport {
    return {
      originated: structuredClone(this.originated),
      transmitted: structuredClone(this.transmitted),
      informationBytes: this.informationBytes,
      serviceBytes: this.serviceBytes,
      retransmissions: this.retransmissions,
      retransmittedBytes: this.retransmittedBytes,
      delivered: this.delivered,
    };
  }

  private countOriginated(packet: NetworkData) {
    this.count(this.originated, packet);

    if (this.isRetransmission(packet)) {
      this.retransmittedBytes += packet.length;
      this.serviceBytes += packet.length;

      return;
    }

    const payload = getPayloadLength(packet.data);

    this.informationBytes += payload;
    this.serviceBytes += packet.length - payload;
  }

  private isRetransmission({ source, destination, data }: NetworkData): boolean {
    if (data.protocol !== TRANSPORT_PROTOCOL.TCP) {
      return false;
    }

    const kind = classifySegment(data);

    if (kind !== SEGMENT_KIND.SYN && kind !== SEGMENT_KIND.DATA) {
      return false;
    }

    const key = `${source.id}>${destination.id}:${kind}@${data.sequence}`;

    if (this.sentOnce.has(key)) {
      return true;
    }

    this.sentOnce.add(key);

    return false;
  }

  private count(tallies: TallyByClass, packet: NetworkData) {
    const tally = tallies[classifyTransportData(packet.data)];

    tally.packets++;
    tally.bytes += packet.length;
  }
}
