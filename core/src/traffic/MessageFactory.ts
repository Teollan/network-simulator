import type { ApplicationData } from '@netsim/core/protocol/application/ApplicationData';
import type { Transmission } from '@netsim/core/traffic/Transmission';
import { Serial } from '@netsim/core/util/Serial';

export class MessageFactory {
  private serial: Serial = new Serial();

  fromTransmission(transmission: Transmission): ApplicationData {
    return {
      id: this.serial.next(),
      length: transmission.size,
    };
  }
}
