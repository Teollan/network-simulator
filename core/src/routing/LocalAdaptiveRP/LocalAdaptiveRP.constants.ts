import {
  LINK_TYPE,
  type Link,
} from '@netsim/core/network/Link';

export const DEFAULT_CONGESTION_AVOIDANCE_FACTOR = 1;

export const DEFAULT_METRIC = (link: Link) => link.weight;

export const LINK_TYPE_FACTOR = {
  [LINK_TYPE.FULL_DUPLEX]: 1,
  [LINK_TYPE.HALF_DUPLEX]: 2, // Assume half-duplex links have the same number of frames queued on the other side
};

