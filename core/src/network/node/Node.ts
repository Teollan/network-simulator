import type {
  BufferCapacity,
  NodeType,
} from '@netsim/core/network/node/Node.typedefs';

export interface Node {
  id: number;
  label: string;
  type: NodeType;
  regionId: number | null;
  bufferSize: BufferCapacity;
}
