// Port of kernel/src/device/mod.rs, registry.rs, and drivers/mod.rs

export enum DeviceType {
  Char = 'Char',
  Block = 'Block',
  Input = 'Input',
  Display = 'Display',
  Timer = 'Timer',
  Bus = 'Bus',
  Network = 'Network',
}

export interface DeviceInfo {
  id: number;
  name: string;
  deviceType: DeviceType;
}

export class DeviceRegistry {
  private devices: DeviceInfo[] = [];

  public reset(): void {
    this.devices = [];
  }

  public register(name: string, deviceType: DeviceType): DeviceInfo {
    const info: DeviceInfo = {
      id: this.devices.length + 1,
      name,
      deviceType,
    };
    this.devices.push(info);
    return info;
  }

  public initPlatformDrivers(): void {
    this.reset();
    this.register('UART 16550 Serial (COM1)', DeviceType.Char);
    this.register('VGA 80x25 Text Display', DeviceType.Display);
    this.register('8042 PS/2 Keyboard', DeviceType.Input);
    this.register('8253 PIT System Timer', DeviceType.Timer);
    this.register('In-Memory Block RAMDisk', DeviceType.Block);
  }

  public count(): number {
    return this.devices.length;
  }

  public getDevices(): DeviceInfo[] {
    return this.devices.map((d) => ({ ...d }));
  }
}
