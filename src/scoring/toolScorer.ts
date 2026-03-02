import path from "node:path";
import fs from "node:fs/promises";
import { TaskGraph } from "../types";

const TOOLS_PATH = path.resolve(process.cwd(), "storage/tools.json");

interface ToolStats {
  runs: number;
  totalScore: number;
}

type ToolStatsMap = Record<string, ToolStats>;

async function load(): Promise<ToolStatsMap> {
  try {
    const raw = await fs.readFile(TOOLS_PATH, "utf8");
    return JSON.parse(raw) as ToolStatsMap;
  } catch {
    return {};
  }
}

export async function scoreTools(graph: TaskGraph, score: number): Promise<void> {
  const data = await load();
  for (const node of graph.nodes) {
    const prev = data[node.tool] ?? { runs: 0, totalScore: 0 };
    data[node.tool] = {
      runs: prev.runs + 1,
      totalScore: Number((prev.totalScore + score).toFixed(4))
    };
  }
  await fs.writeFile(TOOLS_PATH, JSON.stringify(data, null, 2), "utf8");
}
