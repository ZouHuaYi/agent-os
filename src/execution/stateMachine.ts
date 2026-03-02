export type NodeState = "pending" | "running" | "succeeded" | "failed" | "timeout";

export class ExecutionStateMachine {
  private readonly states = new Map<string, NodeState>();

  setPending(nodeId: string): void {
    this.states.set(nodeId, "pending");
  }

  start(nodeId: string): void {
    this.states.set(nodeId, "running");
  }

  succeed(nodeId: string): void {
    this.states.set(nodeId, "succeeded");
  }

  fail(nodeId: string, timeout = false): void {
    this.states.set(nodeId, timeout ? "timeout" : "failed");
  }

  snapshot(): Record<string, NodeState> {
    return Object.fromEntries(this.states.entries());
  }
}
