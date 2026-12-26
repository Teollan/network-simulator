import { LINK_TYPE } from '@netsim/core/network/Link';
import { ETHERNET2_MAX_PAYLOAD_LENGTH } from '@netsim/core/protocol/data-link/impl/Ethernet2/Ethernet2.constants';
import type { Ethernet2Frame } from '@netsim/core/protocol/data-link/impl/Ethernet2/Ethernet2.frame';
import { getEthernet2FrameLength } from '@netsim/core/protocol/data-link/impl/Ethernet2/Ethernet2.helpers';
import type {
  Ethernet2LowerBoundary,
  Ethernet2UpperBoundary,
} from '@netsim/core/protocol/data-link/impl/Ethernet2/Ethernet2.services';
import { LAYER } from '@netsim/core/protocol/Layer';
import type {
  Protocol,
  Service,
} from '@netsim/core/protocol/Protocol';
import {
  PACKET_DROP_REASON,
  type RelativeSimulationEvent,
} from '@netsim/core/simulation/events/SimulationEvent';
import {
  makeBufferChangeEvent,
  makeDropEvent,
  makeIndicationEvent,
  makeRequestEvent,
} from '@netsim/core/simulation/events/SimulationEvent.helpers';
import { TURNAROUND_DELAY } from '@netsim/core/simulation/simulation.constants';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';
import { Queue } from '@netsim/core/util/Queue';

interface QueuedFrame {
  frame: Ethernet2Frame;
  length: number; // bytes, the whole frame
}

// TODO: implement CSMA/CD backoff
// Ethernet II (DIX) framing: best effort, a frame failing the FCS check is dropped silently and never retransmitted.
// Queues one buffer per outgoing line and takes turns on half-duplex lines, deferring to a busy line instead of
// colliding (no CSMA/CD backoff)
export class Ethernet2 implements Protocol<Ethernet2UpperBoundary, Ethernet2LowerBoundary> {
  readonly id = 'data_link::ethernet2';
  readonly layer = LAYER.DATA_LINK;
  readonly host: StatefulNode;

  above: Protocol<Service, Ethernet2UpperBoundary> | null = null;
  below: Protocol<Ethernet2LowerBoundary, Service> | null = null;

  private buffers = new Map<StatefulNode, Queue<QueuedFrame>>(); // one per outgoing line, by peer
  private reportedLengths = new Map<StatefulNode, number>(); // buffer lengths last put in the trace, by peer

  constructor(host: StatefulNode) {
    this.host = host;
  }

  onRequest({ data, context }: Ethernet2UpperBoundary['request']): RelativeSimulationEvent[] {
    const { next, length } = context;

    if (length > ETHERNET2_MAX_PAYLOAD_LENGTH) {
      throw new Error(`[Ethernet II] A ${length} B packet does not fit into a ${ETHERNET2_MAX_PAYLOAD_LENGTH} B payload`);
    }

    const buffer = this.bufferTo(next);

    if (buffer.isFull()) {
      return [makeDropEvent(this, data, PACKET_DROP_REASON.BUFFER_OVERFLOW)];
    }

    buffer.push({
      frame: {
        source: this.host,
        destination: next,
        data,
      },
      length: getEthernet2FrameLength(length),
    });

    return [...this.pump(next, true), ...this.reportBuffer(next)];
  }

  onIndication({ data: frame, context }: Ethernet2LowerBoundary['indication']): RelativeSimulationEvent[] {
    if (context.corrupted) {
      return [makeDropEvent(this, frame.data, PACKET_DROP_REASON.CORRUPTED)];
    }

    if (!this.above) {
      throw Error('Ethernet II protocol is not connected to a network layer!');
    }

    return [makeIndicationEvent(this.above, {
      data: frame.data,
      context: { previous: frame.source },
    })];
  }

  onConfirm({ context }: Ethernet2LowerBoundary['confirm']): RelativeSimulationEvent[] {
    return this.pump(context.next, false);
  }

  getQueueLength(peer: StatefulNode): number {
    return this.bufferTo(peer).length;
  }

  // asks this end's physical layer to send the next frame for the line to the peer, also when the peer's end
  // hands it the turn on a half-duplex line; null if nothing is waiting
  transmitNextTo(peer: StatefulNode, delay: number): RelativeSimulationEvent[] | null {
    const next = this.bufferTo(peer).pop();

    if (!next) {
      return null;
    }

    if (!this.below) {
      throw Error('Ethernet II protocol is not connected to a physical layer!');
    }

    return [makeRequestEvent(this.below, {
      data: next.frame,
      context: {
        next: peer,
        length: next.length,
      },
    }, delay), ...this.reportBuffer(peer)];
  }

  private pump(peer: StatefulNode, listenBeforeTalk: boolean): RelativeSimulationEvent[] {
    const link = this.host.getLinkTo(peer);

    if (listenBeforeTalk && link.isBusy) {
      // both ends of a shared half-duplex line can ask for it at the same moment,
      // and the loser finds the line busy and defers, like carrier sense in CSMA.
      // Its frame stays buffered and the handover picks it up later.
      return [];
    }

    const next = !listenBeforeTalk && link.type === LINK_TYPE.HALF_DUPLEX
      ? this.pickHalfDuplexHandover(peer)
      : this.pickSameDirection(peer);

    if (!next) {
      link.isBusy = false;

      return [];
    }

    link.isBusy = true;

    return next;
  }

  private pickSameDirection(peer: StatefulNode): RelativeSimulationEvent[] | null {
    return this.transmitNextTo(peer, 0);
  }

  // Turn-taking: the other side goes first if it has frames waiting,
  // paying the turnaround for both ends to switch between transmit and receive
  private pickHalfDuplexHandover(peer: StatefulNode): RelativeSimulationEvent[] | null {
    return this.peerOf(peer)
      .transmitNextTo(this.host, TURNAROUND_DELAY) ?? this.pickSameDirection(peer);
  }

  // a buffer change event for the trace if the line's queue has grown or shrunk since the last one
  private reportBuffer(peer: StatefulNode): RelativeSimulationEvent[] {
    const length = this.getQueueLength(peer);

    if (length === (this.reportedLengths.get(peer) ?? 0)) {
      return [];
    }

    this.reportedLengths.set(peer, length);

    return [makeBufferChangeEvent(this, peer, length)];
  }

  // TODO: this sucks
  private peerOf(peer: StatefulNode): Ethernet2 {
    return peer.stack.dataLink as unknown as Ethernet2;
  }

  private bufferTo(peer: StatefulNode): Queue<QueuedFrame> {
    let buffer = this.buffers.get(peer);

    if (!buffer) {
      this.host.getLinkTo(peer); // throws unless the peer is a neighbor

      const { bufferSize } = this.host;

      buffer = new Queue<QueuedFrame>(bufferSize.overrides?.[peer.id] ?? bufferSize.default);
      this.buffers.set(peer, buffer);
    }

    return buffer;
  }
}
