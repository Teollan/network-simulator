import type { Transmission } from '@netsim/core/protocol/physical/impl/SimulationPhysicalProtocol/SimulationPhysicalProtocol.transmission';
import { Random } from 'random';

export class Gremlin {
  private random: Random;

  constructor(seed: number) {
    this.random = new Random(`${seed}/gremlin`);
  }

  public rollForCorruption(transmission: Pick<Transmission, 'source' | 'destination' | 'length'>) {
    const link = transmission.source.getLinkTo(transmission.destination);
    const ber = link.bitErrorRate;
    const bits = transmission.length * 8;

    // math magic to avoid floating-point values collapsing to 0
    // readable formula: P(cor) = 1 - (1 - ber)^bits
    const probabilityOfCorruption = -Math.expm1(bits * Math.log1p(-ber));

    return this.random.float(0, 1) < probabilityOfCorruption;
  }

  public pickWaitTime(max: number) {
    return this.random.float(0, max);
  }
}
