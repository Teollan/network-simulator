import type { ApplicationData } from '@km/core/protocol/application/ApplicationData';
import type { Transmission } from '@km/core/traffic/Transmission';
import { Serial } from '@km/core/util/Serial';

export class MessageFactory {
  private serial: Serial = new Serial();

  fromTransmission(transmission: Transmission): ApplicationData {
    return {
      id: this.serial.next(),
      length: transmission.size,
    };
  }
}
