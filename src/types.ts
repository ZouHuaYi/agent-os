export interface TaskNode {
  id: string;
  tool: string;
  input: unknown;
  timeout: number;
}

export interface TaskGraph {
  readonly nodes: readonly TaskNode[];
}

export interface ExecutionContext {
  task: string;
  startAt: number;
}

export interface ExecutionResult {
  outputs: Record<string, unknown>;
  finalOutput: unknown;
  interrupted: boolean;
}

export interface ValidationResult {
  ok: boolean;
  reason?: string;
}
