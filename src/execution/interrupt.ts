export type InterruptHook = (nodeId: string) => Promise<boolean> | boolean;

class InterruptController {
  private hooks: InterruptHook[] = [];

  addHook(hook: InterruptHook): void {
    this.hooks.push(hook);
  }

  async shouldInterrupt(nodeId: string): Promise<boolean> {
    for (const hook of this.hooks) {
      if (await hook(nodeId)) {
        return true;
      }
    }
    return false;
  }
}

export const interruptController = new InterruptController();
