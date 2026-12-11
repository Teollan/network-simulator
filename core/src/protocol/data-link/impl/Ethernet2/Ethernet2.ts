import { LINK_TYPE } from '@netsim/core/network/Link';
import {
  DATA_LINK_ACTION,
  type DataLinkAction,
} from '@netsim/core/protocol/data-link/DataLinkAction';
import type { DataLinkProtocol } from '@netsim/core/protocol/data-link/DataLinkProtocol';
import { PACKET_DROP_REASON } from '@netsim/core/simulation/events/SimulationEvent';
import { TURNAROUND_DELAY } from '@netsim/core/simulation/simulation.constants';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';
import type { Ethernet2Frame } from '@netsim/core/protocol/data-link/impl/Ethernet2/Ethernet2Frame';
import type { NetworkData } from '@netsim/core/protocol/network/NetworkData';
import { Queue } from '@netsim/core/util/Queue';

export const ETHERNET2_HEADER_LENGTH = 14; // bytes: destination MAC 6, source MAC 6, EtherType 2
export const ETHERNET2_FCS_LENGTH = 4; // bytes, CRC-32
export const ETHERNET2_MIN_PAYLOAD_LENGTH = 46; // bytes: shorter payloads are padded, so no frame is under 64 B
export const ETHERNET2_MAX_PAYLOAD_LENGTH = 1500; // bytes

// Header, payload padded to the minimum, FCS: 64 to 1518 B.
// The preamble with its start delimiter (8 B) and the inter-frame gap (12 B) are not counted
export function getEthernet2FrameLength(payloadLength: number): number {
  return ETHERNET2_HEADER_LENGTH + Math.max(payloadLength, ETHERNET2_MIN_PAYLOAD_LENGTH) + ETHERNET2_FCS_LENGTH;
}

interface NextTransmission {
  frame: Ethernet2Frame;
  delay: number;
}

// Ethernet II (DIX) framing: best effort, a frame failing the FCS check is dropped silently and never retransmitted.
// Queues one buffer per outgoing line and takes turns on half-duplex lines, deferring to a busy line instead of
// colliding (no CSMA/CD backoff)
export class Ethernet2 implements DataLinkProtocol {
  private readonly host: StatefulNode;

  private buffers = new Map<StatefulNode, Queue<Ethernet2Frame>>(); // one per outgoing line, by peer

  constructor(host: StatefulNode) {
    this.host = host;
  }

  onSend(packet: NetworkData, next: StatefulNode): DataLinkAction[] {
    const frame = this.encapsulate(packet, next);
    const { destination } = frame;

    const buffer = this.bufferTo(destination);

    if (buffer.isFull()) {
      return [{
        kind: DATA_LINK_ACTION.DROP,
        data: frame.data,
        reason: PACKET_DROP_REASON.BUFFER_OVERFLOW,
      }];
    }

    buffer.push(frame);

    return [{
      kind: DATA_LINK_ACTION.PUMP,
      peer: destination,
      listenBeforeTalk: true,
    }];
  }

  onPump(peer: StatefulNode, listenBeforeTalk: boolean): DataLinkAction[] {
    const link = this.host.getLinkTo(peer);

    if (listenBeforeTalk && link.isBusy) {
      // Naming reads like it always pumps, but it may not:
      // both ends of a shared half-duplex line can request it at the same moment,
      // and the loser finds the line busy and defers, like carrier sense in CSMA.
      // Its frame stays buffered and the handover pump picks it up later.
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
      kind: DATA_LINK_ACTION.TRANSMIT,
      frame: next.frame,
      delay: next.delay,
    }];
  }

  onReceive(frame: Ethernet2Frame): DataLinkAction[] {
    if (frame.isCorrupted) {
      return [{
        kind: DATA_LINK_ACTION.DROP,
        data: frame.data,
        reason: PACKET_DROP_REASON.CORRUPTED,
      }];
    }

    return [{
      kind: DATA_LINK_ACTION.RECEIVE,
      previous: frame.source,
      data: frame.data,
    }];
  }

  onTimeout(): DataLinkAction[] {
    throw new Error('[Ethernet II] Runs no timers: nothing is acknowledged or retransmitted');
  }

  getQueueLength(peer: StatefulNode): number {
    return this.bufferTo(peer).length;
  }

  // the next frame for the line to the peer, for when the peer's end takes its turn on a half-duplex line
  takeNextFrameTo(peer: StatefulNode): Ethernet2Frame | null {
    return this.bufferTo(peer).pop();
  }

  private pickSameDirection(peer: StatefulNode): NextTransmission | null {
    const sameDirectionFrame = this.bufferTo(peer).pop();

    if (!sameDirectionFrame) {
      return null;
    }

    return {
      frame: sameDirectionFrame,
      delay: 0,
    };
  }

  // Turn-taking: the other side goes first if it has frames waiting,
  // paying the turnaround for both ends to switch between transmit and receive
  private pickHalfDuplexHandover(peer: StatefulNode): NextTransmission | null {
    const other = peer.dataLinkProtocol as Ethernet2; // one stack per simulation, so the peer runs Ethernet II too

    const oppositeDirectionFrame = other.takeNextFrameTo(this.host);

    if (oppositeDirectionFrame) {
      return {
        frame: oppositeDirectionFrame,
        delay: TURNAROUND_DELAY,
      };
    }

    return this.pickSameDirection(peer);
  }

  private encapsulate(packet: NetworkData, next: StatefulNode): Ethernet2Frame {
    if (packet.length > ETHERNET2_MAX_PAYLOAD_LENGTH) {
      throw new Error(`[Ethernet II] A ${packet.length} B packet does not fit into a ${ETHERNET2_MAX_PAYLOAD_LENGTH} B payload`);
    }

    return {
      source: this.host,
      destination: next,
      data: packet,
      length: getEthernet2FrameLength(packet.length),
      isCorrupted: false,
    };
  }

  private bufferTo(peer: StatefulNode): Queue<Ethernet2Frame> {
    let buffer = this.buffers.get(peer);

    if (!buffer) {
      this.host.getLinkTo(peer); // throws unless the peer is a neighbor

      const { bufferSize } = this.host;

      buffer = new Queue<Ethernet2Frame>(bufferSize.overrides?.[peer.id] ?? bufferSize.default);
      this.buffers.set(peer, buffer);
    }

    return buffer;
  }
}
