import path from "node:path";
import { TaskGraph } from "../types";
import { getStorageAdapter } from "../storage/adapter";

const CURRENT_PATH = path.resolve(process.cwd(), "storage/executionGraph.current.json");
const LAST_GOOD_PATH = path.resolve(process.cwd(), "storage/executionGraph.lastGood.json");

interface GraphSnapshot {
  task: string;
  graph: TaskGraph;
  createdAt: number;
}

export async function snapshotCurrentGraph(task: string, graph: TaskGraph): Promise<void> {
  const adapter = getStorageAdapter();
  const snapshot: GraphSnapshot = {
    task,
    graph,
    createdAt: Date.now()
  };
  await adapter.writeText(CURRENT_PATH, JSON.stringify(snapshot, null, 2));
}

export async function commitGraphAsLastGood(task: string, graph: TaskGraph): Promise<void> {
  const adapter = getStorageAdapter();
  const snapshot: GraphSnapshot = {
    task,
    graph,
    createdAt: Date.now()
  };
  await adapter.writeText(LAST_GOOD_PATH, JSON.stringify(snapshot, null, 2));
}

export async function rollbackToLastGoodGraph(): Promise<GraphSnapshot | null> {
  const adapter = getStorageAdapter();
  try {
    const raw = await adapter.readText(LAST_GOOD_PATH);
    if (raw === null) {
      return null;
    }
    const snapshot = JSON.parse(raw) as GraphSnapshot;
    await adapter.writeText(CURRENT_PATH, JSON.stringify(snapshot, null, 2));
    return snapshot;
  } catch {
    return null;
  }
}
