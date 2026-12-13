import type {
  Down,
  Drop,
  TimerCancel,
  TimerFired,
  TimerStart,
  Up,
} from '@netsim/core/simulation/SimulationAction';
import type { Layer } from '@netsim/core/protocol/Layer';

export interface Payload<Data = unknown, Context = unknown> {
  data: Data;
  context: Context;
}

// What crosses between two neighbouring layers: what the upper one hands down and what the lower one hands up.
// The down action a layer returns is the very action the layer below gets, so both sides share this one type,
// e.g. network <-> data link: down { packet, next hop, length }, up { packet, previous hop }
export interface Boundary<Down extends Payload = Payload, Up extends Payload = Payload> {
  down: Down;
  up: Up;
}

// A protocol's own steps, namespaced by the protocol, e.g. 'x25::switch'; the 'sim::' namespace is reserved
export interface CustomAction extends Payload {
  kind: `${string}::${string}`;
}

// Without a delay the simulation hands a custom action straight back within the same event; with one it schedules
// it as an event after that many ms (0: later in the same instant, after what is already queued), shown in the trace
export type Delayed<A extends CustomAction> = A & { delay?: number };

// Rejects custom kinds in the reserved namespace
type NotReserved<A extends CustomAction> = A['kind'] extends `sim::${string}` ? never : A;

// Whatever a protocol may be handed or hand back as data: its own data units and those of its neighbors
type DataOf<Above extends Boundary, Below extends Boundary> =
  | Above['down']['data']
  | Below['down']['data']
  | Below['up']['data'];

export type ProtocolInput<Above extends Boundary, Below extends Boundary, Custom extends CustomAction> =
  | Down<Above>
  | Up<Below>
  | TimerFired
  | NotReserved<Custom>;

export type ProtocolOutput<Above extends Boundary, Below extends Boundary, Custom extends CustomAction> =
  | Down<Below>
  | Up<Above>
  | TimerStart
  | TimerCancel
  | Drop<DataOf<Above, Below>>
  | Delayed<NotReserved<Custom>>;

// A layer-agnostic protocol: it takes actions and returns actions.
// The simulation handles the reserved "sim::" kinds the same way
// for every layer and hands every other kind back to the protocol
// that returned it.
export interface Protocol<Above extends Boundary, Below extends Boundary, Custom extends CustomAction = never> {
  readonly id: string;
  readonly layer: Layer;

  dispatch(action: ProtocolInput<Above, Below, Custom>): ProtocolOutput<Above, Below, Custom>[];
}
