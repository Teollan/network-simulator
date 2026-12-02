export class Queue<T> {
  private items: T[] = [];
  private capacity: number;

  constructor(capacity = Infinity) {
    this.capacity = capacity;
  }

  get length(): number {
    return this.items.length;
  }

  isFull(): boolean {
    return this.items.length >= this.capacity;
  }

  isEmpty(): boolean {
    return this.items.length === 0;
  }

  push(...items: T[]): void {
    if (this.length + items.length > this.capacity) {
      throw Error('Queue is full!');
    }

    this.items.push(...items);
  }

  pop(): T | null {
    return this.items.shift() ?? null;
  }

  first(): T | null {
    return this.items.at(0) ?? null;
  }
}
