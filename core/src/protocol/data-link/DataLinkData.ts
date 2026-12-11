import type { Ethernet2Frame } from '@netsim/core/protocol/data-link/impl/Ethernet2/Ethernet2Frame';
import type { LapbFrame } from '@netsim/core/protocol/data-link/impl/LAPB/LapbFrame';

export type DataLinkData = Ethernet2Frame | LapbFrame;
