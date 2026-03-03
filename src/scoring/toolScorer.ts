import { TaskGraph, ToolRunMetric } from "../types";
import { skillStatsManager } from "../skills/bootstrap";

function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-x));
}

export async function getToolWeight(tool: string): Promise<number> {
  const stat = await skillStatsManager.get(tool);
  if (!stat || stat.totalCalls === 0) {
    return 0.8;
  }

  const avgScore = stat.totalScore / Math.max(stat.totalCalls, 1);
  const successRate = stat.successCalls / Math.max(stat.totalCalls, 1);
  const avgCost = stat.totalCost / Math.max(stat.totalCalls, 1);
  const raw = avgScore + successRate - avgCost;

  const normalized = sigmoid(raw);
  return Number(Math.max(0.05, Math.min(0.99, normalized)).toFixed(4));
}

export async function rollbackToolScore(): Promise<boolean> {
  return skillStatsManager.rollback();
}

export async function scoreTools(
  graph: TaskGraph,
  score: number,
  metrics: ToolRunMetric[],
  rolledBack: boolean
): Promise<void> {
  const adjustedScore = rolledBack ? -Math.abs(score) : score;

  for (const metric of metrics) {
    await skillStatsManager.addScore(metric.tool, adjustedScore);
  }

  for (const node of graph.nodes) {
    const names = node.tool.split("|").map((x) => x.trim()).filter(Boolean);
    for (const name of names) {
      await skillStatsManager.addScore(name, 0);
    }
  }
}
