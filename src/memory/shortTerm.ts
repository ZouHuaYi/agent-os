export class ShortTermMemory {
  private buffer: Array<{ role: string; content: string }> = [];
  private readonly maxItems: number;

  constructor(maxItems = 8) {
    this.maxItems = maxItems;
  }

  append(role: string, content: string): void {
    this.buffer.push({ role, content });
    if (this.buffer.length > this.maxItems) {
      this.buffer = this.buffer.slice(-this.maxItems);
    }
  }

  read(): Array<{ role: string; content: string }> {
    return [...this.buffer];
  }
}
