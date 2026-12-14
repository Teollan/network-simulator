import { LINK_TYPE } from '@netsim/core/network/Link';
import { ETHERNET2_MAX_PAYLOAD_LENGTH } from '@netsim/core/protocol/data-link/impl/Ethernet2/Ethernet2.constants';
import type { Ethernet2Frame } from '@netsim/core/protocol/data-link/impl/Ethernet2/Ethernet2.frame';
import { getEthernet2FrameLength } from '@netsim/core/protocol/data-link/impl/Ethernet2/Ethernet2.helpers';
import type { Ethernet2UpperBoundary } from '@netsim/core/protocol/data-link/impl/Ethernet2/Ethernet2.services';
import { LAYER } from '@netsim/core/protocol/Layer';
import type { PhysicalService } from '@netsim/core/protocol/physical/Physical.services';
import type { Transmission } from '@netsim/core/protocol/physical/Transmission';
import type {
  Protocol,
  Service,
} from '@netsim/core/protocol/Protocol';
import {
  PACKET_DROP_REASON,
  type RelativeSimulationEvent,
  SIMULATION_EVENT,
} from '@netsim/core/simulation/events/SimulationEvent';
import {
  makeDropEvent,
  makeIndicationEvent,
} from '@netsim/core/simulation/events/SimulationEvent.helpers';
import { TURNAROUND_DELAY } from '@netsim/core/simulation/simulation.constants';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';
import { Queue } from '@netsim/core/util/Queue';
import { Serial } from '@netsim/core/util/Serial';

interface QueuedFrame {
  frame: Ethernet2Frame;
  length: number; // bytes, the whole frame
}

interface NextTransmission {
  transmission: Transmission;
  delay: number;
}

// TODO: implement CSMA/CD backoff
// TODO: move TX/RX to Physical layer
// Ethernet II (DIX) framing: best effort, a frame failing the FCS check is dropped silently and never retransmitted.
// Queues one buffer per outgoing line and takes turns on half-duplex lines, deferring to a busy line instead of
// colliding (no CSMA/CD backoff)
export class Ethernet2 implements Protocol<Ethernet2UpperBoundary, PhysicalService<Ethernet2Frame>> {
  readonly id = 'data_link::ethernet2';
  readonly layer = LAYER.DATA_LINK;

  above: Protocol<Service, Ethernet2UpperBoundary> | null = null;
  below: Protocol<PhysicalService<Ethernet2Frame>, Service> | null = null; // stays empty: see PhysicalService

  private readonly host: StatefulNode;

  private buffers = new Map<StatefulNode, Queue<QueuedFrame>>(); // one per outgoing line, by peer

  // each transmission names a timer of its sender's, fired once the line is free for the sender's next frame
  private readonly lineTimers = new Serial();
  private readonly linesByTimerId = new Map<number, StatefulNode>();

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

    return this.pump(next, true);
  }

  onIndication({ data: frame, context }: PhysicalService<Ethernet2Frame>['indication']): RelativeSimulationEvent[] {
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

  // the line to a peer is free again
  onTimer(timerId: number): RelativeSimulationEvent[] {
    const peer = this.linesByTimerId.get(timerId);

    if (!peer) {
      return [];
    }

    this.linesByTimerId.delete(timerId);

    return this.pump(peer, false);
  }

  getQueueLength(peer: StatefulNode): number {
    return this.bufferTo(peer).length;
  }

  // the next frame for the line to the peer, for when the peer's end takes its turn on a half-duplex line
  takeNextTransmissionTo(peer: StatefulNode): Transmission | null {
    const next = this.bufferTo(peer).pop();

    return next ? this.transmissionOf(next) : null;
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

    return [{
      kind: SIMULATION_EVENT.PHYSICAL_TX_START,
      data: { transmission: next.transmission },
      eta: next.delay,
    }];
  }

  private pickSameDirection(peer: StatefulNode): NextTransmission | null {
    const transmission = this.takeNextTransmissionTo(peer);

    if (!transmission) {
      return null;
    }

    return {
      transmission,
      delay: 0,
    };
  }

  // Turn-taking: the other side goes first if it has frames waiting,
  // paying the turnaround for both ends to switch between transmit and receive
  private pickHalfDuplexHandover(peer: StatefulNode): NextTransmission | null {
    const oppositeDirection = this.peerOf(peer).takeNextTransmissionTo(this.host);

    if (oppositeDirection) {
      return {
        transmission: oppositeDirection,
        delay: TURNAROUND_DELAY,
      };
    }

    return this.pickSameDirection(peer);
  }

  private transmissionOf({ frame, length }: QueuedFrame): Transmission {
    const lineTimerId = this.lineTimers.next();

    this.linesByTimerId.set(lineTimerId, frame.destination);

    return {
      sender: this,
      receiver: this.peerOf(frame.destination),
      source: frame.source,
      destination: frame.destination,
      frame,
      length,
      lineTimerId,
      corrupted: false,
    };
  }

  // One stack per simulation, so the peer runs Ethernet II too.
  // TODO: read it off the peer's stack once nodes hold the new protocols
  private peerOf(peer: StatefulNode): Ethernet2 {
    return peer.dataLinkProtocol as unknown as Ethernet2;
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
