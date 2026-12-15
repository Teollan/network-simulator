import {
  describe,
  expect,
  it,
} from 'vitest';
import { SimulationApplicationProtocol } from '@netsim/core/protocol/application/impl/SimulationApplicationProtocol/SimulationApplicationProtocol';
import type { SimulationApplicationLowerBoundary } from '@netsim/core/protocol/application/impl/SimulationApplicationProtocol/SimulationApplicationProtocol.services';
import type {
  Protocol,
  Service,
} from '@netsim/core/protocol/Protocol';
import {
  type RelativeSimulationEvent,
  SIMULATION_EVENT,
} from '@netsim/core/simulation/events/SimulationEvent';
import type { StatefulNetwork } from '@netsim/core/simulation/state/StatefulNetwork';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';
import { ScriptedTrafficGenerator } from '@netsim/core/traffic/generator/impl/ScriptedTrafficGenerator';
import type { Transmission } from '@netsim/core/traffic/Transmission';

// Spec for the application as the simulation models it:
// - it starts every one of its node's traffic generators, setting a timer for each one's first transmission
// - when a timer fires, it sends that transmission down to the transport and sets the timer for the next one;
//   the generators time their transmissions from the start, so each timer runs from the one before it
// - a message is named after its source node and its place among the node's messages: <node id>::<serial>
// - an arriving message is consumed: nothing follows from it

// The application only carries node references and its transport around, it never calls into them
const A = { id: 1 } as unknown as StatefulNode;
const B = { id: 2 } as unknown as StatefulNode;
const C = { id: 3 } as unknown as StatefulNode;
const NODES = [A, B, C];
const TOPOLOGY = { getNode: (id: number) => NODES.find((node) => node.id === id)! } as unknown as StatefulNetwork;
const TRANSPORT = { id: 'transport' } as unknown as Protocol<SimulationApplicationLowerBoundary, Service>;

function makeGenerator(...transmissions: Transmission[]): ScriptedTrafficGenerator {
  return new ScriptedTrafficGenerator({
    sourceId: A.id,
    transmissions,
  });
}

function makeApplication(...generators: ScriptedTrafficGenerator[]): SimulationApplicationProtocol {
  const application = new SimulationApplicationProtocol(A, {
    generators,
    topology: TOPOLOGY,
  });

  application.below = TRANSPORT;

  return application;
}

function timers(events: RelativeSimulationEvent[]) {
  return events.flatMap((event) => (event.kind === SIMULATION_EVENT.TIMER
    ? [{
      timerId: event.data.timerId,
      eta: event.eta,
    }]
    : []));
}

function sent(events: RelativeSimulationEvent[]): SimulationApplicationLowerBoundary['request'][] {
  return events.flatMap((event) => (
    event.kind === SIMULATION_EVENT.REQUEST ? [event.data.request as SimulationApplicationLowerBoundary['request']] : []
  ));
}

// Fires each timer as it comes due and collects what the application sends, in order
function runAll(application: SimulationApplicationProtocol) {
  const due = timers(application.onStart()).map(({ timerId, eta }) => ({
    timerId,
    at: eta,
  }));
  const log: {
    at: number;
    request: ReturnType<typeof sent>[number];
  }[] = [];

  while (due.length) {
    due.sort((a, b) => a.at - b.at);

    const { timerId, at } = due.shift()!;
    const events = application.onTimer(timerId);

    log.push(...sent(events).map((request) => ({
      at,
      request,
    })));
    due.push(...timers(events).map(({ timerId: next, eta }) => ({
      timerId: next,
      at: at + eta,
    })));
  }

  return log;
}

describe('SimulationApplicationProtocol', () => {
  describe('starting', () => {
    it('should set a timer for each generator\'s first transmission and send nothing yet', () => {
      const application = makeApplication(
        makeGenerator({
          time: 10,
          destinationId: B.id,
          size: 64,
        }),
        makeGenerator({
          time: 25,
          destinationId: C.id,
          size: 32,
        }),
      );

      const events = application.onStart();

      expect(events.map(({ kind }) => kind)).toEqual([SIMULATION_EVENT.TIMER, SIMULATION_EVENT.TIMER]);
      expect(timers(events).map(({ eta }) => eta)).toEqual([10, 25]);
      expect(events.every((event) => event.kind === SIMULATION_EVENT.TIMER && event.data.protocol === application))
        .toBe(true);
    });

    it('should set no timer for a generator with nothing to send', () => {
      expect(makeApplication(makeGenerator()).onStart()).toEqual([]);
    });
  });

  describe('sending', () => {
    it('should hand a due transmission to the transport, addressed and sized as generated', () => {
      const application = makeApplication(makeGenerator({
        time: 10,
        destinationId: B.id,
        size: 64,
      }));
      const [{ timerId }] = timers(application.onStart());

      expect(sent(application.onTimer(timerId))).toEqual([{
        data: {
          id: '1::1',
          length: 64,
        },
        context: {
          source: A,
          destination: B,
          length: 64,
        },
      }]);
    });

    it('should time each transmission from the one before it', () => {
      const application = makeApplication(makeGenerator(
        {
          time: 10,
          destinationId: B.id,
          size: 64,
        },
        {
          time: 25,
          destinationId: B.id,
          size: 64,
        },
      ));
      const [{ timerId }] = timers(application.onStart());

      expect(timers(application.onTimer(timerId)).map(({ eta }) => eta)).toEqual([15]);
    });

    it('should send every transmission at its time, interleaving the generators', () => {
      const application = makeApplication(
        makeGenerator(
          {
            time: 10,
            destinationId: B.id,
            size: 1,
          },
          {
            time: 30,
            destinationId: B.id,
            size: 3,
          },
        ),
        makeGenerator({
          time: 20,
          destinationId: C.id,
          size: 2,
        }),
      );

      expect(runAll(application).map(({ at, request }) => ({
        at,
        size: request.context.length,
      }))).toEqual([
        {
          at: 10,
          size: 1,
        },
        {
          at: 20,
          size: 2,
        },
        {
          at: 30,
          size: 3,
        },
      ]);
    });

    it('should number the node\'s messages in the order they go out, across its generators', () => {
      const application = makeApplication(
        makeGenerator({
          time: 20,
          destinationId: B.id,
          size: 1,
        }),
        makeGenerator({
          time: 10,
          destinationId: C.id,
          size: 1,
        }),
      );

      expect(runAll(application).map(({ request }) => request.data.id)).toEqual(['1::1', '1::2']);
    });

    it('should stop once a generator runs out', () => {
      const application = makeApplication(makeGenerator({
        time: 10,
        destinationId: B.id,
        size: 1,
      }));
      const [{ timerId }] = timers(application.onStart());

      expect(timers(application.onTimer(timerId))).toEqual([]);
    });

    it('should ignore a timer it does not know, or one that already fired', () => {
      const application = makeApplication(makeGenerator({
        time: 10,
        destinationId: B.id,
        size: 1,
      }));
      const [{ timerId }] = timers(application.onStart());

      application.onTimer(timerId);

      expect(application.onTimer(timerId)).toEqual([]);
      expect(application.onTimer(42)).toEqual([]);
    });

    it('should refuse to send without a transport below', () => {
      const application = makeApplication(makeGenerator({
        time: 10,
        destinationId: B.id,
        size: 1,
      }));
      const [{ timerId }] = timers(application.onStart());

      application.below = null;

      expect(() => application.onTimer(timerId)).toThrow();
    });
  });

  describe('receiving', () => {
    it('should consume an arriving message', () => {
      const application = makeApplication();

      expect(application.onIndication({
        data: {
          id: '2::1',
          length: 64,
        },
        context: { previous: B },
      })).toEqual([]);
    });
  });
});
