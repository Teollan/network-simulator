import type { ApplicationData } from '@/modules/protocol/application/ApplicationData';
import type { Transmission } from '@/modules/traffic/Transmission';
import { Serial } from '@/modules/util/Serial';

export class MessageFactory {
  private serial: Serial = new Serial();

  fromTransmission(transmission: Transmission): ApplicationData {
    return {
      id: this.serial.next(),
      length: transmission.size,
    };
  }
}
