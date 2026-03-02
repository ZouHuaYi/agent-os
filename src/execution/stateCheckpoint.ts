import path from "node:path";
import fs from "node:fs/promises";
import { ToolRunMetric, TaskGraph } from "../types";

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
  await fs.writeFile(CURRENT_PATH, JSON.stringify(state, null, 2), "utf8");
}

export async function saveExecutionSafePoint(checkpoint: ExecutionCheckpoint): Promise<void> {
  await fs.writeFile(CURRENT_PATH, JSON.stringify(checkpoint, null, 2), "utf8");
  await fs.writeFile(SAFE_PATH, JSON.stringify(checkpoint, null, 2), "utf8");
}

async function load(pathName: string): Promise<ExecutionCheckpoint | null> {
  try {
    const raw = await fs.readFile(pathName, "utf8");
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
  const checkpoint = await load(SAFE_PATH);
  if (!checkpoint) {
    return null;
  }
  await fs.writeFile(CURRENT_PATH, JSON.stringify(checkpoint, null, 2), "utf8");
  return checkpoint;
}
