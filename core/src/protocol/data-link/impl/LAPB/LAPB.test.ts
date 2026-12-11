import {
  describe,
  expect,
  it,
} from 'vitest';
import {
  LINK_MEDIUM,
  LINK_TYPE,
  type LinkType,
} from '@netsim/core/network/Link';
import type { BufferSize } from '@netsim/core/network/node/Node.typedefs';
import {
  DATA_LINK_ACTION,
  type DataLinkAction,
} from '@netsim/core/protocol/data-link/DataLinkAction';
import {
  getLapbFrameLength,
  LAPB,
  LAPB_ADDRESS,
  LAPB_ADDRESS_LENGTH,
  LAPB_CONTROL_LENGTH,
  LAPB_DEFAULT_WINDOW,
  LAPB_FCS_LENGTH,
  LAPB_FLAG_LENGTH,
  LAPB_FRAME,
  LAPB_MODULUS,
} from '@netsim/core/protocol/data-link/impl/LAPB/LAPB';
import type {
  LapbFrame,
  LapbFrameType,
} from '@netsim/core/protocol/data-link/impl/LAPB/LapbFrame';
import type { NetworkData } from '@netsim/core/protocol/network/NetworkData';
import { PACKET_DROP_REASON } from '@netsim/core/simulation/events/SimulationEvent';
import { TURNAROUND_DELAY } from '@netsim/core/simulation/simulation.constants';
import { makeStatefulLink } from '@netsim/core/simulation/state/StatefulLink';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';

// Spec for LAPB, basic (modulo 8) operation, ITU-T X.25 (10/96) clause 2:
// - frame: flag, address, control, information (I frames only), 16-bit FCS, flag (§2.2.7, Table 2-1)
// - address A or B: a command carries the receiver's address, a response the sender's (§2.4.2); on each line the
//   lower node id plays the DTE (address A) and the other end the DCE (address B), the same tie-break as X.25
// - the link is set up on first use: SABM with P = 1, answered by UA, both ends reset V(S) and V(R) (§2.4.4.1);
//   T1 resends an unanswered SABM; frames other than SABM and UA are ignored until the link is up;
//   SABMs crossing on the line are both answered with UA (§2.4.4.5.1); a SABM on a working link resets it (§2.4.8.2)
// - I frames are numbered N(S) = V(S) modulo 8, carry N(R) = V(R), at most k outstanding (§2.3.2.2, §2.4.5.1);
//   T1 runs while any I frame is unacknowledged (§2.4.5.1, §2.4.5.5)
// - an in-sequence I frame is accepted and acknowledged by the next I frame or an RR (§2.4.5.2); an out-of-sequence
//   one is discarded and answered with one REJ until the expected frame arrives (§2.4.5.4, §2.3.4.4);
//   a command with P = 1 is answered by a response with F = 1 (§2.4.3)
// - REJ makes the sender go back to N(R) (§2.4.5.6); T1 running out puts it in timer recovery: it retransmits the
//   oldest unacknowledged I frame with P = 1 and sends nothing new until a supervisory response with F = 1 (§2.4.5.9)
// - a frame failing the FCS check is discarded without any action (§2.3.5.3)
// - line control is the same as Ethernet II's: one buffer per line, carrier sense, half-duplex turn-taking
// Our own choices, not the Recommendation's: frames are built when the line takes them, so N(R) is always current;
// timer recovery always retransmits rather than polling with RR; after a reset the outstanding I frames are sent
// again under new numbers, since our packet layer has no recovery of its own

const T1 = 100;
const BUFFER_SIZE = 16;

interface End {
  node: StatefulNode;
  lapb: LAPB;
}

// Two nodes on one line, each running LAPB. A has the lower id, so it is the DTE end
function makeLine({
  type = LINK_TYPE.FULL_DUPLEX,
  bufferSize = { default: BUFFER_SIZE },
  k,
}: {
  type?: LinkType;
  bufferSize?: BufferSize;
  k?: number;
} = {}) {
  const link = makeStatefulLink({
    id: 1,
    sourceId: 1,
    targetId: 2,
    type,
    medium: LINK_MEDIUM.GROUND,
    weight: 1,
    bitErrorRate: 0,
  });

  const makeEnd = (id: number): End => {
    const node = {
      id,
      bufferSize,
      getLinkTo: (peer: StatefulNode) => {
        if (peer.id !== 1 && peer.id !== 2) {
          throw Error('Nodes are not connected!');
        }

        return link.getProxy(node);
      },
    } as unknown as StatefulNode & { dataLinkProtocol: LAPB };

    const lapb = new LAPB(node, {
      t1: T1,
      k,
    });

    node.dataLinkProtocol = lapb;

    return {
      node,
      lapb,
    };
  };

  const A = makeEnd(1);
  const B = makeEnd(2);

  return {
    A,
    B,
    isBusy: (from: End, to: End) => from.node.getLinkTo(to.node).isBusy,
  };
}

// LAPB only reads a packet's length
function makePacket(length = 100): NetworkData {
  return { length } as NetworkData;
}

function makePackets(count: number): NetworkData[] {
  return Array.from({ length: count }, () => makePacket());
}

function ofKind<K extends DataLinkAction['kind']>(actions: DataLinkAction[], kind: K) {
  return actions.filter((action): action is Extract<DataLinkAction, { kind: K }> => action.kind === kind);
}

function framesOf(actions: DataLinkAction[]): LapbFrame[] {
  return ofKind(actions, DATA_LINK_ACTION.TRANSMIT).map(({ frame }) => frame as LapbFrame);
}

function delivered(actions: DataLinkAction[]): NetworkData[] {
  return ofKind(actions, DATA_LINK_ACTION.RECEIVE).map(({ data }) => data);
}

function types(frames: LapbFrame[]): LapbFrameType[] {
  return frames.map(({ type }) => type);
}

function sendAll(from: End, to: End, packets: NetworkData[]): DataLinkAction[] {
  return packets.flatMap((packet) => from.lapb.onSend(packet, to.node));
}

// Runs a full-duplex line from one end until it has nothing more to send: the first pump listens before talking,
// the next ones are the line freeing up after each frame
function flush(from: End, to: End) {
  const actions: DataLinkAction[] = [];
  let step = from.lapb.onPump(to.node, true);

  for (let guard = 0; guard < 100; guard++) {
    actions.push(...step);

    if (!framesOf(step).length) {
      return {
        frames: framesOf(actions),
        actions,
      };
    }

    step = from.lapb.onPump(to.node, false);
  }

  throw new Error('The line never went quiet');
}

function receiveAll(to: End, frames: LapbFrame[]): DataLinkAction[] {
  return frames.flatMap((frame) => to.lapb.onReceive(frame));
}

// Sets the link up from A with the packets queued; returns what A sends once it is up
function open(A: End, B: End, packets: NetworkData[]) {
  const queued = sendAll(A, B, packets);
  const setup = flush(A, B);

  receiveAll(B, setup.frames);

  const answer = flush(B, A);
  const connected = receiveAll(A, answer.frames);
  const sent = flush(A, B);

  return {
    queued,
    setup,
    answer,
    connected,
    sent,
  };
}

// Brings the link up at both ends without any data, as if each end had answered the other's SABM,
// and takes the UAs off the line
function connect(A: End, B: End) {
  A.lapb.onReceive(makeFrame(B, A, 'command', {
    type: LAPB_FRAME.SABM,
    pf: true,
  }));
  B.lapb.onReceive(makeFrame(A, B, 'command', {
    type: LAPB_FRAME.SABM,
    pf: true,
  }));
  flush(A, B);
  flush(B, A);
}

// The address a node answers to on the line: the lower id is the DTE (A)
function addressOf(end: End): number {
  return end.node.id === 1 ? LAPB_ADDRESS.A : LAPB_ADDRESS.B;
}

// Frames as the other end would send them
function makeFrame(
  from: End,
  to: End,
  role: 'command' | 'response',
  fields: Pick<LapbFrame, 'type'> & Partial<Pick<LapbFrame, 'ns' | 'nr' | 'pf' | 'data'>>,
): LapbFrame {
  return {
    address: role === 'command' ? addressOf(to) : addressOf(from),
    pf: false,
    ...fields,
    source: from.node,
    destination: to.node,
    length: getLapbFrameLength(fields.data?.length ?? 0),
    isCorrupted: false,
  };
}

function iFrame(from: End, to: End, ns: number, nr: number, data: NetworkData, pf = false): LapbFrame {
  return makeFrame(from, to, 'command', {
    type: LAPB_FRAME.I,
    ns,
    nr,
    pf,
    data,
  });
}

function rr(from: End, to: End, nr: number, { role = 'response', pf = false }: {
  role?: 'command' | 'response';
  pf?: boolean;
} = {}): LapbFrame {
  return makeFrame(from, to, role, {
    type: LAPB_FRAME.RR,
    nr,
    pf,
  });
}

function rej(from: End, to: End, nr: number, pf = false): LapbFrame {
  return makeFrame(from, to, 'response', {
    type: LAPB_FRAME.REJ,
    nr,
    pf,
  });
}

function timerOf(actions: DataLinkAction[]): number {
  const [start] = ofKind(actions, DATA_LINK_ACTION.TIMER_START);

  if (!start) {
    throw new Error('Expected T1 to start');
  }

  return start.timerId;
}

describe('LAPB', () => {
  describe('frame format', () => {
    it('should frame with a flag, an address and a control octet, a 16-bit FCS and a closing flag', () => {
      expect(LAPB_FLAG_LENGTH).toBe(1);
      expect(LAPB_ADDRESS_LENGTH).toBe(1);
      expect(LAPB_CONTROL_LENGTH).toBe(1);
      expect(LAPB_FCS_LENGTH).toBe(2);
      expect(getLapbFrameLength(0)).toBe(6);
      expect(getLapbFrameLength(100)).toBe(106);
    });

    it('should use the single link addresses A and B', () => {
      expect(LAPB_ADDRESS).toEqual({
        A: 0x03,
        B: 0x01,
      });
    });

    it('should encode the frame types as in Table 2-7, with N(S), N(R) and P/F clear', () => {
      expect(LAPB_FRAME).toEqual({
        I: 0x00,
        RR: 0x01,
        RNR: 0x05,
        REJ: 0x09,
        SABM: 0x2F,
        DISC: 0x43,
        DM: 0x0F,
        UA: 0x63,
        FRMR: 0x87,
      });
    });

    it('should number modulo 8 and allow 7 outstanding I frames by default', () => {
      expect(LAPB_MODULUS).toBe(8);
      expect(LAPB_DEFAULT_WINDOW).toBe(7);
    });

    it('should carry a packet in an I frame of its length plus the overhead', () => {
      const { A, B } = makeLine();
      const packet = makePacket(100);

      const [iFrameSent] = open(A, B, [packet]).sent.frames;

      expect(iFrameSent.type).toBe(LAPB_FRAME.I);
      expect(iFrameSent.data).toBe(packet);
      expect(iFrameSent.length).toBe(getLapbFrameLength(100));
    });

    it('should send supervisory and unnumbered frames without an information field', () => {
      const { A, B } = makeLine();

      const { setup, answer } = open(A, B, [makePacket()]);
      const [sabm] = setup.frames;
      const [ua] = answer.frames;

      for (const frame of [sabm, ua]) {
        expect(frame.data).toBeUndefined();
        expect(frame.length).toBe(getLapbFrameLength(0));
      }
    });

    it('should send intact frames from this end to the next hop', () => {
      const { A, B } = makeLine();

      const [frame] = open(A, B, [makePacket()]).sent.frames;

      expect(frame.source).toBe(A.node);
      expect(frame.destination).toBe(B.node);
      expect(frame.isCorrupted).toBe(false);
    });
  });

  describe('addressing', () => {
    it('should address commands to the other end and responses from itself', () => {
      const { A, B } = makeLine();

      const { setup, answer, sent } = open(A, B, [makePacket()]);

      receiveAll(B, sent.frames);

      const [sabm] = setup.frames;
      const [ua] = answer.frames;
      const [iFrameFromA] = sent.frames;
      const [rrFromB] = flush(B, A).frames;

      expect(sabm.address).toBe(LAPB_ADDRESS.B); // command from the DTE to the DCE
      expect(iFrameFromA.address).toBe(LAPB_ADDRESS.B); // command from the DTE to the DCE
      expect(ua.address).toBe(LAPB_ADDRESS.B); // response from the DCE
      expect(rrFromB.address).toBe(LAPB_ADDRESS.B); // response from the DCE
    });

    it('should address its own I frames to A and its responses from B at the DCE end', () => {
      const { A, B } = makeLine();

      connect(A, B);
      sendAll(B, A, [makePacket()]);

      const [iFrameFromB] = flush(B, A).frames;

      receiveAll(A, [iFrameFromB]);

      const [rrFromA] = flush(A, B).frames;

      expect(iFrameFromB.address).toBe(LAPB_ADDRESS.A); // command from the DCE to the DTE
      expect(rrFromA.address).toBe(LAPB_ADDRESS.A); // response from the DTE
    });
  });

  describe('link set-up', () => {
    it('should open the link with a SABM command polling for an answer before sending any data', () => {
      const { A, B } = makeLine();

      sendAll(A, B, makePackets(3));

      const { frames } = flush(A, B);

      expect(types(frames)).toEqual([LAPB_FRAME.SABM]);
      expect(frames[0].pf).toBe(true);
    });

    it('should start T1 with the SABM', () => {
      const { A, B } = makeLine();

      sendAll(A, B, [makePacket()]);

      const starts = ofKind(flush(A, B).actions, DATA_LINK_ACTION.TIMER_START);

      expect(starts).toHaveLength(1);
      expect(starts[0]).toMatchObject({
        host: A.node,
        time: T1,
      });
    });

    it('should open the link only once for many packets', () => {
      const { A, B } = makeLine();

      sendAll(A, B, [makePacket()]);
      flush(A, B);
      sendAll(A, B, makePackets(2));

      expect(flush(A, B).frames).toEqual([]);
    });

    it('should resend the SABM and restart T1 when T1 runs out unanswered', () => {
      const { A, B } = makeLine();

      sendAll(A, B, [makePacket()]);

      const first = flush(A, B);
      const retry = [...A.lapb.onTimeout(timerOf(first.actions)), ...flush(A, B).actions];

      expect(types(framesOf(retry))).toEqual([LAPB_FRAME.SABM]);
      expect(ofKind(retry, DATA_LINK_ACTION.TIMER_START)).toHaveLength(1);
    });

    it('should answer a SABM with UA, setting F to the P bit it got', () => {
      const { A, B } = makeLine();

      B.lapb.onReceive(makeFrame(A, B, 'command', {
        type: LAPB_FRAME.SABM,
        pf: true,
      }));

      const { frames } = flush(B, A);

      expect(types(frames)).toEqual([LAPB_FRAME.UA]);
      expect(frames[0].pf).toBe(true);
    });

    it('should send data right after answering with UA', () => {
      const { A, B } = makeLine();
      const packet = makePacket();

      B.lapb.onReceive(makeFrame(A, B, 'command', {
        type: LAPB_FRAME.SABM,
        pf: true,
      }));
      sendAll(B, A, [packet]);

      const { frames } = flush(B, A);

      expect(types(frames)).toEqual([LAPB_FRAME.UA, LAPB_FRAME.I]);
      expect(frames[1]).toMatchObject({
        ns: 0,
        nr: 0,
        data: packet,
      });
    });

    it('should stop T1 and send the held data, numbered from 0, once UA arrives', () => {
      const { A, B } = makeLine();
      const packets = makePackets(3);

      const { setup, connected, sent } = open(A, B, packets);

      expect(ofKind(connected, DATA_LINK_ACTION.TIMER_CANCEL)).toEqual([{
        kind: DATA_LINK_ACTION.TIMER_CANCEL,
        host: A.node,
        timerId: timerOf(setup.actions),
      }]);
      expect(sent.frames.map(({ ns, nr, data }) => ({
        ns,
        nr,
        data,
      }))).toEqual([
        {
          ns: 0,
          nr: 0,
          data: packets[0],
        },
        {
          ns: 1,
          nr: 0,
          data: packets[1],
        },
        {
          ns: 2,
          nr: 0,
          data: packets[2],
        },
      ]);
    });

    it('should ignore frames other than SABM and UA until the link is up', () => {
      const { A, B } = makeLine();

      sendAll(A, B, [makePacket()]);
      flush(A, B);

      const actions = A.lapb.onReceive(iFrame(B, A, 0, 0, makePacket(), true));

      expect(delivered(actions)).toEqual([]);
      expect(flush(A, B).frames).toEqual([]);
    });

    it('should answer both SABMs with UA when both ends open the link at once', () => {
      const { A, B } = makeLine();
      const fromA = makePacket();
      const fromB = makePacket();

      sendAll(A, B, [fromA]);
      sendAll(B, A, [fromB]);

      const sabmFromA = flush(A, B).frames;
      const sabmFromB = flush(B, A).frames;

      receiveAll(A, sabmFromB);
      receiveAll(B, sabmFromA);

      const aSends = flush(A, B).frames;
      const bSends = flush(B, A).frames;

      expect(types(aSends)).toEqual([LAPB_FRAME.UA, LAPB_FRAME.I]);
      expect(types(bSends)).toEqual([LAPB_FRAME.UA, LAPB_FRAME.I]);
      expect(delivered(receiveAll(A, bSends))).toEqual([fromB]);
      expect(delivered(receiveAll(B, aSends))).toEqual([fromA]);
    });
  });

  describe('sending I frames', () => {
    it('should number I frames modulo 8', () => {
      const { A, B } = makeLine();

      const { sent } = open(A, B, makePackets(10));

      receiveAll(B, sent.frames);
      receiveAll(A, flush(B, A).frames);

      const rest = flush(A, B).frames;

      expect([...sent.frames, ...rest].map(({ ns }) => ns)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 0, 1]);
    });

    it('should stop at k outstanding I frames until they are acknowledged', () => {
      const { A, B } = makeLine();

      const { sent } = open(A, B, makePackets(LAPB_DEFAULT_WINDOW + 1));

      expect(sent.frames).toHaveLength(LAPB_DEFAULT_WINDOW);

      A.lapb.onReceive(rr(B, A, 1));

      expect(flush(A, B).frames.map(({ ns }) => ns)).toEqual([LAPB_DEFAULT_WINDOW]);
    });

    it('should honour a configured window', () => {
      const { A, B } = makeLine({ k: 2 });

      expect(open(A, B, makePackets(5)).sent.frames).toHaveLength(2);
    });

    it('should start T1 once for all the outstanding I frames', () => {
      const { A, B } = makeLine();

      const { sent } = open(A, B, makePackets(3));

      expect(ofKind(sent.actions, DATA_LINK_ACTION.TIMER_START)).toHaveLength(1);
    });

    it('should restart T1 when an acknowledgement leaves I frames outstanding', () => {
      const { A, B } = makeLine();

      const { sent } = open(A, B, makePackets(3));
      const actions = A.lapb.onReceive(rr(B, A, 1));

      expect(ofKind(actions, DATA_LINK_ACTION.TIMER_CANCEL)).toEqual([{
        kind: DATA_LINK_ACTION.TIMER_CANCEL,
        host: A.node,
        timerId: timerOf(sent.actions),
      }]);
      expect(ofKind(actions, DATA_LINK_ACTION.TIMER_START)).toHaveLength(1);
    });

    it('should stop T1 once every I frame is acknowledged', () => {
      const { A, B } = makeLine();

      open(A, B, makePackets(3));

      const actions = A.lapb.onReceive(rr(B, A, 3));

      expect(ofKind(actions, DATA_LINK_ACTION.TIMER_CANCEL)).toHaveLength(1);
      expect(ofKind(actions, DATA_LINK_ACTION.TIMER_START)).toEqual([]);
    });

    it('should not restart T1 for an acknowledgement of nothing new', () => {
      const { A, B } = makeLine();

      open(A, B, makePackets(3));
      A.lapb.onReceive(rr(B, A, 1));

      const actions = A.lapb.onReceive(rr(B, A, 1));

      expect(ofKind(actions, DATA_LINK_ACTION.TIMER_CANCEL)).toEqual([]);
      expect(ofKind(actions, DATA_LINK_ACTION.TIMER_START)).toEqual([]);
    });

    it('should acknowledge received I frames in the N(R) of its own I frames rather than with an RR', () => {
      const { A, B } = makeLine();

      const { sent } = open(A, B, makePackets(2));

      sendAll(B, A, [makePacket()]);
      receiveAll(B, sent.frames);

      const { frames } = flush(B, A);

      expect(types(frames)).toEqual([LAPB_FRAME.I]);
      expect(frames[0].nr).toBe(2);
    });
  });

  describe('receiving I frames', () => {
    it('should pass an in-sequence I frame\'s packet up, naming the neighbour it came from', () => {
      const { A, B } = makeLine();
      const packet = makePacket();

      connect(A, B);

      const actions = B.lapb.onReceive(iFrame(A, B, 0, 0, packet));

      expect(ofKind(actions, DATA_LINK_ACTION.RECEIVE)).toEqual([{
        kind: DATA_LINK_ACTION.RECEIVE,
        previous: A.node,
        data: packet,
      }]);
    });

    it('should acknowledge with one RR response once it has nothing to send', () => {
      const { A, B } = makeLine();

      connect(A, B);
      receiveAll(B, [iFrame(A, B, 0, 0, makePacket()), iFrame(A, B, 1, 0, makePacket())]);

      const { frames } = flush(B, A);

      expect(frames).toHaveLength(1);
      expect(frames[0]).toMatchObject({
        type: LAPB_FRAME.RR,
        nr: 2,
        pf: false,
        address: LAPB_ADDRESS.B,
      });
    });

    it('should ask for the line once it owes an acknowledgement', () => {
      const { A, B } = makeLine();

      connect(A, B);

      const actions = B.lapb.onReceive(iFrame(A, B, 0, 0, makePacket()));

      expect(ofKind(actions, DATA_LINK_ACTION.PUMP)).toEqual([{
        kind: DATA_LINK_ACTION.PUMP,
        peer: A.node,
        listenBeforeTalk: true,
      }]);
    });

    it('should discard an out-of-sequence I frame and send one REJ for the expected one', () => {
      const { A, B } = makeLine();

      connect(A, B);

      const actions = receiveAll(B, [
        iFrame(A, B, 0, 0, makePacket()),
        iFrame(A, B, 2, 0, makePacket()),
        iFrame(A, B, 3, 0, makePacket()),
      ]);
      const { frames } = flush(B, A);

      expect(delivered(actions)).toHaveLength(1);
      expect(frames).toHaveLength(1);
      expect(frames[0]).toMatchObject({
        type: LAPB_FRAME.REJ,
        nr: 1,
      });
    });

    it('should accept the expected I frame after a REJ and reject again on a new gap', () => {
      const { A, B } = makeLine();
      const expected = makePacket();

      connect(A, B);
      receiveAll(B, [iFrame(A, B, 1, 0, makePacket())]);
      flush(B, A);

      const accepted = B.lapb.onReceive(iFrame(A, B, 0, 0, expected));

      receiveAll(B, [iFrame(A, B, 3, 0, makePacket())]);

      expect(delivered(accepted)).toEqual([expected]);
      expect(types(flush(B, A).frames)).toEqual([LAPB_FRAME.REJ]);
    });

    it('should send no further REJ while the requested I frame is still missing', () => {
      const { A, B } = makeLine();

      connect(A, B);
      B.lapb.onReceive(iFrame(A, B, 1, 0, makePacket()));
      flush(B, A);
      B.lapb.onReceive(iFrame(A, B, 2, 0, makePacket()));

      expect(flush(B, A).frames).toEqual([]);
    });

    it('should not deliver a duplicate I frame', () => {
      const { A, B } = makeLine();
      const packet = makePacket();

      connect(A, B);
      B.lapb.onReceive(iFrame(A, B, 0, 0, packet));

      expect(delivered(B.lapb.onReceive(iFrame(A, B, 0, 0, packet)))).toEqual([]);
    });

    it('should answer an I frame with P = 1 with a supervisory response with F = 1', () => {
      const { A, B } = makeLine();

      connect(A, B);
      B.lapb.onReceive(iFrame(A, B, 0, 0, makePacket(), true));

      const { frames } = flush(B, A);

      expect(frames).toHaveLength(1);
      expect(frames[0]).toMatchObject({
        type: LAPB_FRAME.RR,
        nr: 1,
        pf: true,
        address: LAPB_ADDRESS.B,
      });
    });

    it('should answer a duplicate I frame with P = 1 with F = 1 and its current N(R)', () => {
      const { A, B } = makeLine();

      connect(A, B);
      B.lapb.onReceive(iFrame(A, B, 0, 0, makePacket()));
      flush(B, A);
      B.lapb.onReceive(iFrame(A, B, 0, 0, makePacket(), true));

      const [response] = flush(B, A).frames;

      expect([LAPB_FRAME.RR, LAPB_FRAME.REJ]).toContain(response.type);
      expect(response).toMatchObject({
        nr: 1,
        pf: true,
        address: LAPB_ADDRESS.B,
      });
    });

    it('should answer an RR command with P = 1 with an RR response with F = 1', () => {
      const { A, B } = makeLine();

      connect(A, B);
      B.lapb.onReceive(rr(A, B, 0, {
        role: 'command',
        pf: true,
      }));

      expect(flush(B, A).frames).toMatchObject([{
        type: LAPB_FRAME.RR,
        nr: 0,
        pf: true,
        address: LAPB_ADDRESS.B,
      }]);
    });

    it('should not answer a response with F = 1', () => {
      const { A, B } = makeLine();

      connect(A, B);
      B.lapb.onReceive(rr(A, B, 0, { pf: true }));

      expect(flush(B, A).frames).toEqual([]);
    });

    it('should take the acknowledgement in a discarded I frame\'s N(R)', () => {
      const { A, B } = makeLine();

      const { sent } = open(A, B, makePackets(2));
      const actions = A.lapb.onReceive(iFrame(B, A, 5, 2, makePacket()));

      expect(delivered(actions)).toEqual([]);
      expect(ofKind(actions, DATA_LINK_ACTION.TIMER_CANCEL)).toEqual([{
        kind: DATA_LINK_ACTION.TIMER_CANCEL,
        host: A.node,
        timerId: timerOf(sent.actions),
      }]);
    });

    it('should discard a corrupted frame without passing anything up or answering', () => {
      const { A, B } = makeLine();

      connect(A, B);

      const corrupted = {
        ...iFrame(A, B, 0, 0, makePacket(), true),
        isCorrupted: true,
      };

      expect(B.lapb.onReceive(corrupted)).toEqual([]);
      expect(flush(B, A).frames).toEqual([]);
    });
  });

  describe('retransmission', () => {
    it('should go back to the N(R) of a REJ and resend everything from there', () => {
      const { A, B } = makeLine();
      const packets = makePackets(3);

      open(A, B, packets);
      A.lapb.onReceive(rej(B, A, 1));

      const { frames } = flush(A, B);

      expect(frames.map(({ ns, data }) => ({
        ns,
        data,
      }))).toEqual([
        {
          ns: 1,
          data: packets[1],
        },
        {
          ns: 2,
          data: packets[2],
        },
      ]);
    });

    it('should send new I frames after the resent ones', () => {
      const { A, B } = makeLine();
      const fresh = makePacket();

      open(A, B, makePackets(2));
      A.lapb.onReceive(rej(B, A, 0));
      sendAll(A, B, [fresh]);

      const { frames } = flush(A, B);

      expect(frames.map(({ ns }) => ns)).toEqual([0, 1, 2]);
      expect(frames[2].data).toBe(fresh);
    });

    it('should recover a lost I frame through REJ end to end', () => {
      const { A, B } = makeLine();
      const packets = makePackets(3);

      const { sent } = open(A, B, packets);
      const [first, , third] = sent.frames;

      const received = receiveAll(B, [first, third]);

      receiveAll(A, flush(B, A).frames);
      received.push(...receiveAll(B, flush(A, B).frames));

      expect(delivered(received)).toEqual(packets);
    });

    it('should enter timer recovery when T1 runs out: resend the oldest I frame polling for an answer', () => {
      const { A, B } = makeLine();
      const packets = makePackets(3);

      const { sent } = open(A, B, packets);
      const actions = [...A.lapb.onTimeout(timerOf(sent.actions)), ...flush(A, B).actions];
      const frames = framesOf(actions);

      expect(frames).toHaveLength(1);
      expect(frames[0]).toMatchObject({
        type: LAPB_FRAME.I,
        ns: 0,
        pf: true,
        data: packets[0],
      });
      expect(ofKind(actions, DATA_LINK_ACTION.TIMER_START)).toHaveLength(1);
    });

    it('should send nothing new in timer recovery', () => {
      const { A, B } = makeLine();

      const { sent } = open(A, B, makePackets(2));

      A.lapb.onTimeout(timerOf(sent.actions));
      flush(A, B);
      sendAll(A, B, [makePacket()]);

      expect(flush(A, B).frames).toEqual([]);
    });

    it('should resend the polling I frame each time T1 runs out in timer recovery', () => {
      const { A, B } = makeLine();

      const { sent } = open(A, B, makePackets(2));

      A.lapb.onTimeout(timerOf(sent.actions));

      const firstPoll = flush(A, B);

      A.lapb.onTimeout(timerOf(firstPoll.actions));

      expect(flush(A, B).frames).toMatchObject([{
        type: LAPB_FRAME.I,
        ns: 0,
        pf: true,
      }]);
    });

    it('should leave timer recovery on a supervisory response with F = 1, resuming from its N(R)', () => {
      const { A, B } = makeLine();
      const packets = makePackets(3);

      const { sent } = open(A, B, packets);

      A.lapb.onTimeout(timerOf(sent.actions));
      flush(A, B);
      A.lapb.onReceive(rr(B, A, 1, { pf: true }));

      const { frames } = flush(A, B);

      expect(frames.map(({ ns, pf, data }) => ({
        ns,
        pf,
        data,
      }))).toEqual([
        {
          ns: 1,
          pf: false,
          data: packets[1],
        },
        {
          ns: 2,
          pf: false,
          data: packets[2],
        },
      ]);
    });

    it('should go back to the response\'s N(R) even when it acknowledges nothing', () => {
      const { A, B } = makeLine();
      const packets = makePackets(3);

      const { sent } = open(A, B, packets);

      A.lapb.onTimeout(timerOf(sent.actions));
      flush(A, B);
      A.lapb.onReceive(rr(B, A, 0, { pf: true }));

      expect(flush(A, B).frames.map(({ ns, data }) => ({
        ns,
        data,
      }))).toEqual([
        {
          ns: 0,
          data: packets[0],
        },
        {
          ns: 1,
          data: packets[1],
        },
        {
          ns: 2,
          data: packets[2],
        },
      ]);
    });

    it('should stay in timer recovery on frames with F = 0', () => {
      const { A, B } = makeLine();

      const { sent } = open(A, B, makePackets(3));

      A.lapb.onTimeout(timerOf(sent.actions));
      flush(A, B);
      A.lapb.onReceive(rr(B, A, 1));

      expect(flush(A, B).frames).toEqual([]);
    });

    it('should recover a lost acknowledgement through timer recovery end to end', () => {
      const { A, B } = makeLine();
      const packets = makePackets(2);

      const { sent } = open(A, B, packets);
      const received = receiveAll(B, sent.frames);

      flush(B, A); // the RR is lost

      const poll = [...A.lapb.onTimeout(timerOf(sent.actions)), ...flush(A, B).actions];

      received.push(...receiveAll(B, framesOf(poll)));
      receiveAll(A, flush(B, A).frames);

      const after = flush(A, B);

      expect(delivered(received)).toEqual(packets);
      expect(after.frames).toEqual([]);
      expect(ofKind(after.actions, DATA_LINK_ACTION.TIMER_START)).toEqual([]);
    });

    it('should reset the link on a SABM: answer UA and resend the outstanding I frames numbered from 0', () => {
      const { A, B } = makeLine();
      const packets = makePackets(2);

      open(A, B, packets);
      A.lapb.onReceive(makeFrame(B, A, 'command', {
        type: LAPB_FRAME.SABM,
        pf: true,
      }));

      const { frames } = flush(A, B);

      expect(types(frames)).toEqual([LAPB_FRAME.UA, LAPB_FRAME.I, LAPB_FRAME.I]);
      expect(frames.slice(1).map(({ ns, nr, data }) => ({
        ns,
        nr,
        data,
      }))).toEqual([
        {
          ns: 0,
          nr: 0,
          data: packets[0],
        },
        {
          ns: 1,
          nr: 0,
          data: packets[1],
        },
      ]);
    });
  });

  describe('timers', () => {
    it('should run T1 for the node that sends, with the configured period', () => {
      const { A, B } = makeLine();

      const { sent } = open(A, B, [makePacket()]);

      expect(ofKind(sent.actions, DATA_LINK_ACTION.TIMER_START)).toMatchObject([{
        host: A.node,
        time: T1,
      }]);
    });

    it('should ignore a timer that already ran out', () => {
      const { A, B } = makeLine();

      const { sent } = open(A, B, [makePacket()]);
      const expired = timerOf(sent.actions);

      A.lapb.onTimeout(expired);
      flush(A, B);

      expect(A.lapb.onTimeout(expired)).toEqual([]);
    });

    it('should ignore a timer it no longer runs', () => {
      const { A, B } = makeLine();

      const { setup } = open(A, B, [makePacket()]);

      expect(A.lapb.onTimeout(timerOf(setup.actions))).toEqual([]);
    });
  });

  describe('line control', () => {
    it('should queue the packet and ask to start the line, listening before talking', () => {
      const { A, B } = makeLine();

      const actions = A.lapb.onSend(makePacket(), B.node);

      expect(actions).toEqual([{
        kind: DATA_LINK_ACTION.PUMP,
        peer: B.node,
        listenBeforeTalk: true,
      }]);
      expect(A.lapb.getQueueLength(B.node)).toBe(1);
    });

    it('should count the packets waiting for their first transmission', () => {
      const { A, B } = makeLine();

      open(A, B, makePackets(LAPB_DEFAULT_WINDOW + 3));

      expect(A.lapb.getQueueLength(B.node)).toBe(3);
    });

    it('should drop a packet that finds the buffer full', () => {
      const { A, B } = makeLine({ bufferSize: { default: 2 } });
      const packet = makePacket();

      sendAll(A, B, makePackets(2));

      expect(A.lapb.onSend(packet, B.node)).toEqual([{
        kind: DATA_LINK_ACTION.DROP,
        data: packet,
        reason: PACKET_DROP_REASON.BUFFER_OVERFLOW,
      }]);
    });

    it('should defer to a busy line when listening before talking', () => {
      const { A, B } = makeLine();

      sendAll(A, B, [makePacket()]);
      A.lapb.onPump(B.node, true);

      expect(A.lapb.onPump(B.node, true)).toEqual([]);
    });

    it('should take the line while a frame is on it and free it once nothing is left', () => {
      const { A, B, isBusy } = makeLine();

      sendAll(A, B, [makePacket()]);
      A.lapb.onPump(B.node, true);

      expect(isBusy(A, B)).toBe(true);
      expect(A.lapb.onPump(B.node, false)).toEqual([]);
      expect(isBusy(A, B)).toBe(false);
    });

    it('should let both directions send at once on a full-duplex line', () => {
      const { A, B } = makeLine();

      sendAll(A, B, [makePacket()]);
      sendAll(B, A, [makePacket()]);
      A.lapb.onPump(B.node, true);

      expect(framesOf(B.lapb.onPump(A.node, true))).toHaveLength(1);
    });

    describe('on a half-duplex line', () => {
      it('should share one line between both directions', () => {
        const { A, B } = makeLine({ type: LINK_TYPE.HALF_DUPLEX });

        sendAll(A, B, [makePacket()]);
        sendAll(B, A, [makePacket()]);
        A.lapb.onPump(B.node, true);

        expect(B.lapb.onPump(A.node, true)).toEqual([]);
      });

      it('should hand the line to the other end after a frame, paying the turnaround', () => {
        const { A, B } = makeLine({ type: LINK_TYPE.HALF_DUPLEX });

        sendAll(A, B, [makePacket()]);

        const [sabm] = framesOf(A.lapb.onPump(B.node, true));

        B.lapb.onReceive(sabm);

        const handover = ofKind(A.lapb.onPump(B.node, false), DATA_LINK_ACTION.TRANSMIT);

        expect(handover).toHaveLength(1);
        expect(handover[0].frame).toMatchObject({
          type: LAPB_FRAME.UA,
          source: B.node,
        });
        expect(handover[0].delay).toBe(TURNAROUND_DELAY);
      });

      it('should run T1 for the other end when its frame goes out on a handover', () => {
        const { A, B } = makeLine({ type: LINK_TYPE.HALF_DUPLEX });

        connect(A, B);
        sendAll(A, B, [makePacket()]);
        sendAll(B, A, [makePacket()]);
        A.lapb.onPump(B.node, true);

        const handover = A.lapb.onPump(B.node, false);

        expect(framesOf(handover)).toMatchObject([{
          type: LAPB_FRAME.I,
          source: B.node,
        }]);
        expect(ofKind(handover, DATA_LINK_ACTION.TIMER_START)).toMatchObject([{ host: B.node }]);
      });
    });
  });

  describe('out of scope for now', () => {
    it.todo('should give up after N2 attempts and reset or disconnect the link (§2.4.5.9, §2.4.4.1)');
    it.todo('should report a busy condition with RNR and stop sending on a received RNR (§2.4.5.7, §2.4.5.8)');
    it.todo('should disconnect with DISC / UA and answer DM in the disconnected phase (§2.4.4.3, §2.4.4.4)');
    it.todo('should reject invalid frames with FRMR (§2.3.4.10, §2.4.8.3)');
    it.todo('should delay acknowledgements by up to T2 to piggyback them (§2.4.9.2)');
  });
});
