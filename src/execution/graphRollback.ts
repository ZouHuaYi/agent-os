import path from "node:path";
import fs from "node:fs/promises";
import { TaskGraph } from "../types";

const CURRENT_PATH = path.resolve(process.cwd(), "storage/executionGraph.current.json");
const LAST_GOOD_PATH = path.resolve(process.cwd(), "storage/executionGraph.lastGood.json");

interface GraphSnapshot {
  task: string;
  graph: TaskGraph;
  createdAt: number;
}

export async function snapshotCurrentGraph(task: string, graph: TaskGraph): Promise<void> {
  const snapshot: GraphSnapshot = {
    task,
    graph,
    createdAt: Date.now()
  };
  await fs.writeFile(CURRENT_PATH, JSON.stringify(snapshot, null, 2), "utf8");
}

export async function commitGraphAsLastGood(task: string, graph: TaskGraph): Promise<void> {
  const snapshot: GraphSnapshot = {
    task,
    graph,
    createdAt: Date.now()
  };
  await fs.writeFile(LAST_GOOD_PATH, JSON.stringify(snapshot, null, 2), "utf8");
}

export async function rollbackToLastGoodGraph(): Promise<GraphSnapshot | null> {
  try {
    const raw = await fs.readFile(LAST_GOOD_PATH, "utf8");
    const snapshot = JSON.parse(raw) as GraphSnapshot;
    await fs.writeFile(CURRENT_PATH, JSON.stringify(snapshot, null, 2), "utf8");
    return snapshot;
  } catch {
    return null;
  }
}
