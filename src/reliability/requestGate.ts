class Semaphore {
  private inFlight = 0;
  private queue: Array<() => void> = [];

  constructor(private readonly maxConcurrent: number) {}

  async withLock<T>(fn: () => Promise<T>): Promise<T> {
    await this.acquire();
    try {
      return await fn();
    } finally {
      this.release();
    }
  }

  private async acquire(): Promise<void> {
    if (this.inFlight < this.maxConcurrent) {
      this.inFlight += 1;
      return;
    }

    await new Promise<void>((resolve) => {
      this.queue.push(resolve);
    });
    this.inFlight += 1;
  }

  private release(): void {
    this.inFlight = Math.max(0, this.inFlight - 1);
    const next = this.queue.shift();
    if (next) {
      next();
    }
  }
}

const gates = new Map<string, Semaphore>();

export async function withRequestGate<T>(key: string, maxConcurrent: number, fn: () => Promise<T>): Promise<T> {
  const limit = Math.max(1, maxConcurrent);
  let gate = gates.get(key);
  if (!gate) {
    gate = new Semaphore(limit);
    gates.set(key, gate);
  }
  return gate.withLock(fn);
}

