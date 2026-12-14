import type { Operation } from '@netsim/core/protocol/Protocol';
import type { StatefulNode } from '@netsim/core/simulation/state/StatefulNode';

export interface LapbUpperBoundary {
  request: Operation<unknown, {
    next: StatefulNode;
    length: number; // bytes
  }>;
  indication: Operation<unknown, {
    previous: StatefulNode;
    length: number; // bytes: flags delimit the frame and nothing is padded, so the information field's length is exact
  }>;
  response: never;
  confirm: never;
}
