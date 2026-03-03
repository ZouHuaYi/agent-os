export interface TaskNode {
  id: string;
  tool: string;
  input: unknown;
  timeout: number;
}

export type StrategyName = "simple" | "search_then_llm";

export interface TaskGraph {
  readonly nodes: readonly TaskNode[];
  readonly strategy?: StrategyName;
  readonly contextCircuit?: {
    triggerCount: number;
    degraded: boolean;
    estimatedTokens: number;
  };
}

export interface ExecutionContext {
  task: string;
  startAt: number;
}

export interface ToolRunMetric {
  nodeId: string;
  requestedTool: string;
  tool: string;
  success: boolean;
  timedOut: boolean;
  latencyMs: number;
  cost: number;
}

export interface ExecutionResult {
  outputs: Record<string, unknown>;
  finalOutput: unknown;
  interrupted: boolean;
  toolMetrics: ToolRunMetric[];
}

export interface ValidationResult {
  ok: boolean;
  reason?: string;
}
