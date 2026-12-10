import type { IPv4Packet } from '@netsim/core/protocol/network/impl/IPv4/IPv4Packet';
import type { X25Packet } from '@netsim/core/protocol/network/impl/X.25/X25Packet';

export type NetworkData = IPv4Packet | X25Packet;
