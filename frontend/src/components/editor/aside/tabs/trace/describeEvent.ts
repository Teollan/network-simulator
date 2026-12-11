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
  PackageOpen,
  PackagePlus,
  RadioTower,
  SignalHigh,
  Route,
  Send,
  Timer,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import type { NetworkData } from '@netsim/core/protocol/network/NetworkData';
import {
  TRANSPORT_PROTOCOL,
  type TransportData,
  type TransportProtocolKind,
} from '@netsim/core/protocol/transport/TransportData';
import {
  SIMULATION_EVENT,
  type SimulationEvent,
} from '@netsim/core/simulation/events/SimulationEvent';

export interface EventDescription {
  icon: LucideIcon;
  title: string;
  isError?: boolean;
}

const PROTOCOL_LABEL: Record<TransportProtocolKind, string> = {
  [TRANSPORT_PROTOCOL.TCP]: 'TCP',
  [TRANSPORT_PROTOCOL.UDP]: 'UDP',
};

const UNIT_LABEL: Record<TransportProtocolKind, string> = {
  [TRANSPORT_PROTOCOL.TCP]: 'segment',
  [TRANSPORT_PROTOCOL.UDP]: 'datagram',
};

export const describeEvent = (
  event: SimulationEvent,
  getLabel: (nodeId: number) => string,
): EventDescription => {
  // IPv4 numbers packets per source, so the source is part of the name
  const packet = ({ source, id }: NetworkData) => `packet ${getLabel(source.id)}#${id}`;

  const segment = ({ protocol, data }: TransportData) => {
    const unit = `${PROTOCOL_LABEL[protocol]} ${UNIT_LABEL[protocol]}`;

    return data ? `${unit} of message ${data.id}` : unit;
  };

  switch (event.kind) {
    case SIMULATION_EVENT.APPLICATION_SEND: {
      const { source, destination, data } = event.data.message;

      return {
        icon: Send,
        title: `message ${data.id} sent ${getLabel(source.id)} → ${getLabel(destination.id)}`,
      };
    }

    case SIMULATION_EVENT.APPLICATION_RECEIVE: {
      const { message, thisNode } = event.data;

      return {
        icon: MailCheck,
        title: `message ${message.id} received at ${getLabel(thisNode.id)}`,
      };
    }

    case SIMULATION_EVENT.TRANSPORT_SEND: {
      const { source, data } = event.data;

      return {
        icon: Layers,
        title: `message ${data.id} handed to the transport at ${getLabel(source.id)}`,
      };
    }

    case SIMULATION_EVENT.TRANSPORT_RECEIVE: {
      const { host, data } = event.data;

      return {
        icon: PackageOpen,
        title: `${segment(data)} received at ${getLabel(host.id)}`,
      };
    }

    case SIMULATION_EVENT.TRANSPORT_TIMEOUT: {
      const { host, timerId } = event.data;

      return {
        icon: Timer,
        title: `timer #${timerId} fired at ${getLabel(host.id)}`,
      };
    }

    case SIMULATION_EVENT.NETWORK_SEND: {
      const { host, data } = event.data;

      return {
        icon: PackagePlus,
        title: `${segment(data)} sent from ${getLabel(host.id)}`,
      };
    }

    case SIMULATION_EVENT.NETWORK_ROUTE: {
      const { host, data } = event.data;

      return {
        icon: Route,
        title: `${packet(data)} routed at ${getLabel(host.id)}`,
      };
    }

    case SIMULATION_EVENT.NETWORK_RECEIVE: {
      const { host, data } = event.data;

      if (data.destination === host) {
        return {
          icon: CircleCheck,
          title: `${packet(data)} delivered to ${getLabel(host.id)}`,
        };
      }

      return {
        icon: ArrowDownToLine,
        title: `${packet(data)} received at ${getLabel(host.id)}`,
      };
    }

    case SIMULATION_EVENT.NETWORK_DROP: {
      const { host, data, reason } = event.data;

      return {
        icon: CircleX,
        title: `${packet(data)} dropped at ${getLabel(host.id)}: ${reason}`,
        isError: true,
      };
    }

    case SIMULATION_EVENT.DATA_LINK_FORWARD: {
      const { data, host, next } = event.data;

      return {
        icon: ListPlus,
        title: `${packet(data)} queued ${getLabel(host.id)} → ${getLabel(next.id)}`,
      };
    }

    case SIMULATION_EVENT.DATA_LINK_PUMP: {
      const { source, destination, listenBeforeTalk } = event.data;

      return {
        icon: ChevronsRight,
        title: `link ${getLabel(source.id)} → ${getLabel(destination.id)} ${listenBeforeTalk ? 'requested' : 'handed over'}`,
      };
    }

    case SIMULATION_EVENT.DATA_LINK_RECEIVE: {
      const { data, source, destination } = event.data.frame;

      return {
        icon: ArrowRight,
        title: `${packet(data)} arrived ${getLabel(source.id)} → ${getLabel(destination.id)}`,
      };
    }

    case SIMULATION_EVENT.DATA_LINK_TIMEOUT: {
      const { host, timerId } = event.data;

      return {
        icon: Timer,
        title: `link timer #${timerId} fired at ${getLabel(host.id)}`,
      };
    }

    case SIMULATION_EVENT.PHYSICAL_TX_START: {
      const { data, source, destination } = event.data.frame;

      return {
        icon: RadioTower,
        title: `${packet(data)} transmission started ${getLabel(source.id)} → ${getLabel(destination.id)}`,
      };
    }

    case SIMULATION_EVENT.PHYSICAL_TX_END: {
      const { data, source, destination } = event.data.frame;

      return {
        icon: ArrowUpFromDot,
        title: `${packet(data)} transmission ended ${getLabel(source.id)} → ${getLabel(destination.id)}`,
      };
    }

    case SIMULATION_EVENT.PHYSICAL_RX_START: {
      const { data, source, destination } = event.data.frame;

      return {
        icon: SignalHigh,
        title: `${packet(data)} reception started ${getLabel(source.id)} → ${getLabel(destination.id)}`,
      };
    }

    case SIMULATION_EVENT.PHYSICAL_RX_END: {
      const { data, source, destination } = event.data.frame;

      return {
        icon: ArrowDownToDot,
        title: `${packet(data)} reception ended ${getLabel(source.id)} → ${getLabel(destination.id)}`,
      };
    }

    case SIMULATION_EVENT.PHYSICAL_CORRUPTION: {
      const { data, source, destination } = event.data.frame;

      return {
        icon: Zap,
        title: `${packet(data)} corrupted ${getLabel(source.id)} → ${getLabel(destination.id)}`,
        isError: true,
      };
    }
  }
};
