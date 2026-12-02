import type {
  BufferSize,
  NodeType,
} from '@km/core/network/node/Node.typedefs';

export interface Node {
  id: number;
  label: string;
  type: NodeType;
  regionId: number;
  bufferSize: BufferSize;
}
