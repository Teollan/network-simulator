import type { Node } from '@netsim/core/network/node/Node';
import type { NODE_TYPE } from '@netsim/core/network/node/Node.constants';

export type NodeType = typeof NODE_TYPE[keyof typeof NODE_TYPE];

export interface BufferCapacity {
  default: number,
  overrides?: Record<number, number> | null;
}

export type CreateNodeFields = Pick<Node, 'label'>
  & Partial<Pick<Node, 'type' | 'bufferSize' | 'regionId'>>;

export type UpdateNodeFields = Pick<Node, 'id'>
  & Partial<Pick<Node, 'label' | 'type' | 'regionId' | 'bufferSize'>>;

export type NodeFilters = Partial<Pick<Node, 'type'>>;
