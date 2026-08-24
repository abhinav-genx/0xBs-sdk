export type GpioLevel = 0 | 1;

export interface GpioEvent {
  pin: number;
  level: GpioLevel;
  note: string;
  waitMs: number;
}

/** In-memory GPIO. Tests skip wall-clock delay; events still record waitMs. */
export class GpioLog {
  readonly pins = new Map<number, GpioLevel>();
  readonly events: GpioEvent[] = [];

  write(pin: number, level: GpioLevel, note: string, waitMs = 0): void {
    this.pins.set(pin, level);
    this.events.push({ pin, level, note, waitMs });
  }

  blinkCount(pin: number): number {
    return this.events.filter((event) => event.pin === pin && event.level === 1).length;
  }
}
