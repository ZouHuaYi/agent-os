import path from "node:path";
import { ToolRunMetric, TaskGraph } from "../types";
import { getStorageAdapter } from "../storage/adapter";

const CURRENT_PATH = path.resolve(process.cwd(), "storage/executionState.current.json");
const SAFE_PATH = path.resolve(process.cwd(), "storage/executionState.lastSafe.json");

export interface ExecutionCheckpoint {
  task: string;
  strategy: string;
  nextNodeIndex: number;
  outputs: Record<string, unknown>;
  lastOutput: unknown;
  toolMetrics: ToolRunMetric[];
  graph: TaskGraph;
  createdAt: number;
}

export async function initExecutionState(task: string, strategy: string, graph: TaskGraph): Promise<void> {
  const adapter = getStorageAdapter();
  const state: ExecutionCheckpoint = {
    task,
    strategy,
    nextNodeIndex: 0,
    outputs: {},
    lastOutput: null,
    toolMetrics: [],
    graph,
    createdAt: Date.now()
  };
  await adapter.writeText(CURRENT_PATH, JSON.stringify(state, null, 2));
}

export async function saveExecutionSafePoint(checkpoint: ExecutionCheckpoint): Promise<void> {
  const adapter = getStorageAdapter();
  await adapter.writeText(CURRENT_PATH, JSON.stringify(checkpoint, null, 2));
  await adapter.writeText(SAFE_PATH, JSON.stringify(checkpoint, null, 2));
}

async function load(pathName: string): Promise<ExecutionCheckpoint | null> {
  const adapter = getStorageAdapter();
  try {
    const raw = await adapter.readText(pathName);
    if (raw === null) {
      return null;
    }
    return JSON.parse(raw) as ExecutionCheckpoint;
  } catch {
    return null;
  }
}

export async function loadLastSafePoint(task: string, strategy: string): Promise<ExecutionCheckpoint | null> {
  const checkpoint = await load(SAFE_PATH);
  if (!checkpoint) {
    return null;
  }
  if (checkpoint.task !== task || checkpoint.strategy !== strategy) {
    return null;
  }
  return checkpoint;
}

export async function rollbackExecutionStateToSafePoint(): Promise<ExecutionCheckpoint | null> {
  const adapter = getStorageAdapter();
  const checkpoint = await load(SAFE_PATH);
  if (!checkpoint) {
    return null;
  }
  await adapter.writeText(CURRENT_PATH, JSON.stringify(checkpoint, null, 2));
  return checkpoint;
}
