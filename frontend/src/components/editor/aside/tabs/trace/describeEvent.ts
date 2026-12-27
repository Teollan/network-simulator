import {
  ArrowDownToDot,
  ArrowDownToLine,
  ArrowRight,
  ArrowUpFromDot,
  ChevronsRight,
  CircleCheck,
  CircleX,
  Layers,
  ListPlus,
  MailCheck,
  PackagePlus,
  RadioTower,
  Route,
  SignalHigh,
  Send,
  Timer,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import type { ApplicationData } from '@netsim/core/protocol/application/impl/SimulationApplicationProtocol/SimulationApplicationProtocol.data';
import { LAPB_FRAME } from '@netsim/core/protocol/data-link/impl/LAPB/LAPB.constants';
import { LAYER } from '@netsim/core/protocol/Layer';
import {
  PTI,
  PTI_MASK,
} from '@netsim/core/protocol/network/impl/X.25/X25.constants';
import type { AnyProtocol } from '@netsim/core/protocol/ProtocolStack';
import {
  SIMULATION_EVENT,
  type SimulationEvent,
} from '@netsim/core/simulation/events/SimulationEvent';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';

export interface EventDescription {
  icon: LucideIcon;
  title: string;
  isError?: boolean;
}

const PROTOCOL_LABEL: Record<string, string> = {
  'application::simulation': 'application',
  'transport::tcp': 'TCP',
  'transport::udp': 'UDP',
  'network::ipv4': 'IPv4',
  'network::x25': 'X.25',
  'data_link::ethernet2': 'Ethernet II',
  'data_link::lapb': 'LAPB',
  'physical::simulation': 'physical layer',
};

const UNIT_LABEL: Record<string, string> = {
  'transport::tcp': 'segment',
  'transport::udp': 'datagram',
};

const nameOf = (protocol: AnyProtocol) => PROTOCOL_LABEL[protocol.id] ?? protocol.id;

// what a transport puts out, and the message inside if there is one
const unitOf = (transport: AnyProtocol | null, pdu: unknown) => {
  const unit = transport ? `${nameOf(transport)} ${UNIT_LABEL[transport.id] ?? 'unit'}` : 'unit';
  const messageId = (pdu as { data?: { id?: string } } | null)?.data?.id;

  return messageId ? `${unit} of message ${messageId}` : unit;
};

const X25_PACKET_LABEL: Record<number, string> = {
  [PTI.CALL_REQUEST]: 'X.25 Call Request',
  [PTI.CALL_ACCEPTED]: 'X.25 Call Accepted',
};

const LAPB_FRAME_LABEL: Record<number, string> = Object.fromEntries(
  Object.entries(LAPB_FRAME).map(([name, type]) => [type, `LAPB ${name}`]),
);

// IPv4 numbers packets per source, so the source is part of the name; X.25 names a packet by its channel
const packetOf = (packet: unknown) => {
  const { source, id, pti, lcgn, lcn } = (packet ?? {}) as {
    source?: StatefulNode;
    id?: unknown;
    pti?: number;
    lcgn?: number;
    lcn?: number;
  };

  if (source && id !== undefined) {
    return `packet ${source.label}#${id}`;
  }

  if (pti !== undefined) {
    const label = (pti & PTI_MASK.DATA) === PTI.DATA ? 'X.25 data packet' : X25_PACKET_LABEL[pti] ?? 'X.25 packet';

    return `${label} on channel ${lcgn}:${lcn}`;
  }

  return 'packet';
};

// the packet a frame carries, or the frame itself when it carries none (LAPB's supervisory and unnumbered frames)
const framedPacketOf = (frame: unknown) => {
  const { data, type } = (frame ?? {}) as {
    data?: unknown;
    type?: number
  };

  return data === undefined && type !== undefined ? LAPB_FRAME_LABEL[type] ?? 'frame' : packetOf(data);
};

export const describeEvent = (event: SimulationEvent): EventDescription => {
  switch (event.kind) {
    case SIMULATION_EVENT.REQUEST: {
      const { protocol, request } = event.data;
      const at = protocol.host.label;

      switch (protocol.layer) {
        case LAYER.TRANSPORT: {
          const { data, context } = request as {
            data: ApplicationData;
            context: {
              source: StatefulNode;
              destination: StatefulNode
            }
          };

          return {
            icon: Send,
            title: `message ${data.id} sent ${context.source.label} → ${context.destination.label}`,
          };
        }

        case LAYER.NETWORK:
          return {
            icon: PackagePlus,
            title: `${unitOf(protocol.above, request.data)} handed to ${nameOf(protocol)} at ${at}`,
          };

        case LAYER.DATA_LINK: {
          const { next } = request.context as { next: StatefulNode };

          return {
            icon: ListPlus,
            title: `${packetOf(request.data)} queued ${at} → ${next.label}`,
          };
        }

        case LAYER.PHYSICAL: {
          const { next } = request.context as { next: StatefulNode };

          return {
            icon: ChevronsRight,
            title: `frame with ${framedPacketOf(request.data)} put on the line ${at} → ${next.label}`,
          };
        }

        default:
          return {
            icon: Layers,
            title: `request to ${nameOf(protocol)} at ${at}`,
          };
      }
    }

    case SIMULATION_EVENT.INDICATION: {
      const { protocol, indication } = event.data;
      const at = protocol.host.label;

      switch (protocol.layer) {
        case LAYER.APPLICATION:
          return {
            icon: MailCheck,
            title: `message ${(indication.data as ApplicationData).id} received at ${at}`,
          };

        case LAYER.TRANSPORT:
          return {
            icon: CircleCheck,
            title: `${unitOf(protocol, indication.data)} delivered to ${at}`,
          };

        case LAYER.NETWORK:
          return {
            icon: ArrowDownToLine,
            title: `${packetOf(indication.data)} received at ${at}`,
          };

        case LAYER.DATA_LINK:
        case LAYER.PHYSICAL: {
          const { previous, corrupted } = indication.context as {
            previous: StatefulNode;
            corrupted: boolean
          };
          const what = `frame with ${framedPacketOf(indication.data)}`;

          return {
            icon: ArrowRight,
            title: `${corrupted ? `corrupted ${what}` : what} arrived ${previous.label} → ${at}`
              + (protocol.layer === LAYER.PHYSICAL ? ' off the line' : ''),
            isError: corrupted,
          };
        }

        default:
          return {
            icon: Layers,
            title: `indication to ${nameOf(protocol)} at ${at}`,
          };
      }
    }

    case SIMULATION_EVENT.RESPONSE:
      return {
        icon: Layers,
        title: `response to ${nameOf(event.data.protocol)} at ${event.data.protocol.host.label}`,
      };

    case SIMULATION_EVENT.CONFIRM: {
      const { protocol, confirm } = event.data;
      const { next } = (confirm.context ?? {}) as { next?: StatefulNode };
      const at = protocol.host.label;

      return {
        icon: ChevronsRight,
        title: next
          ? `line ${at} → ${next.label} free, as ${nameOf(protocol)} hears`
          : `confirm to ${nameOf(protocol)} at ${at}`,
      };
    }

    case SIMULATION_EVENT.TIMER: {
      const { protocol, timerId } = event.data;

      return {
        icon: Timer,
        title: `${nameOf(protocol)} timer #${timerId} fired at ${protocol.host.label}`,
      };
    }

    case SIMULATION_EVENT.TIMER_CANCEL: {
      const { protocol, timerId } = event.data;

      return {
        icon: Timer,
        title: `${nameOf(protocol)} timer #${timerId} cancelled at ${protocol.host.label}`,
      };
    }

    case SIMULATION_EVENT.DROP: {
      const { protocol, data, reason } = event.data;

      return {
        icon: CircleX,
        title: `${packetOf(data)} dropped by ${nameOf(protocol)} at ${protocol.host.label}: ${reason}`,
        isError: true,
      };
    }

    case SIMULATION_EVENT.BUFFER_CHANGE: {
      const { protocol, peer, length } = event.data;

      return {
        icon: Layers,
        title: `buffer ${protocol.host.label} → ${peer.label} now holds ${length}`,
      };
    }

    case SIMULATION_EVENT.ROUTING_TABLE_UPDATE:
      return {
        icon: Route,
        title: `routing table updated at ${event.data.host.label}`,
      };

    case SIMULATION_EVENT.PHYSICAL_TX_START: {
      const { frame, source, destination } = event.data.transmission;

      return {
        icon: RadioTower,
        title: `${framedPacketOf(frame)} transmission started ${source.label} → ${destination.label}`,
      };
    }

    case SIMULATION_EVENT.PHYSICAL_TX_END: {
      const { frame, source, destination } = event.data.transmission;

      return {
        icon: ArrowUpFromDot,
        title: `${framedPacketOf(frame)} transmission ended ${source.label} → ${destination.label}`,
      };
    }

    case SIMULATION_EVENT.PHYSICAL_RX_START: {
      const { frame, source, destination } = event.data.transmission;

      return {
        icon: SignalHigh,
        title: `${framedPacketOf(frame)} reception started ${source.label} → ${destination.label}`,
      };
    }

    case SIMULATION_EVENT.PHYSICAL_RX_END: {
      const { frame, source, destination } = event.data.transmission;

      return {
        icon: ArrowDownToDot,
        title: `${framedPacketOf(frame)} reception ended ${source.label} → ${destination.label}`,
      };
    }

    case SIMULATION_EVENT.PHYSICAL_CORRUPTION: {
      const { frame, source, destination } = event.data.transmission;

      return {
        icon: Zap,
        title: `${framedPacketOf(frame)} corrupted ${source.label} → ${destination.label}`,
        isError: true,
      };
    }
  }
};
