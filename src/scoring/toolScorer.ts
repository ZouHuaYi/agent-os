import path from "node:path";
import fs from "node:fs/promises";
import { TaskGraph, ToolRunMetric } from "../types";
import { getAppConfig } from "../config/appConfig";

const TOOLS_PATH = path.resolve(process.cwd(), "storage/tools.json");
const TOOLS_BACKUP_PATH = path.resolve(process.cwd(), "storage/tools.last.json");

interface ToolStats {
  weight: number;
  success: number;
  fail: number;
  avgLatency: number;
  rollback: number;
  runs: number;
  totalScore: number;
  successStreak: number;
}

type ToolStatsMap = Record<string, ToolStats>;

function normalize(stats?: Partial<ToolStats>): ToolStats {
  return {
    weight: stats?.weight ?? 0.8,
    success: stats?.success ?? 0,
    fail: stats?.fail ?? 0,
    avgLatency: stats?.avgLatency ?? 0,
    rollback: stats?.rollback ?? 0,
    runs: stats?.runs ?? 0,
    totalScore: stats?.totalScore ?? 0,
    successStreak: stats?.successStreak ?? 0
  };
}

async function load(): Promise<ToolStatsMap> {
  try {
    const raw = await fs.readFile(TOOLS_PATH, "utf8");
    const parsed = JSON.parse(raw) as Record<string, Partial<ToolStats>>;
    const out: ToolStatsMap = {};
    for (const [name, stats] of Object.entries(parsed)) {
      out[name] = normalize(stats);
    }
    return out;
  } catch {
    return {};
  }
}

async function save(data: ToolStatsMap): Promise<void> {
  try {
    const previous = await fs.readFile(TOOLS_PATH, "utf8");
    await fs.writeFile(TOOLS_BACKUP_PATH, previous, "utf8");
  } catch {
    // ignore first-write backup errors
  }
  await fs.writeFile(TOOLS_PATH, JSON.stringify(data, null, 2), "utf8");
}

function clampWeight(weight: number): number {
  if (weight < 0.05) {
    return 0.05;
  }
  if (weight > 0.99) {
    return 0.99;
  }
  return Number(weight.toFixed(4));
}

function wilsonLowerBound(success: number, fail: number): number {
  const z = getAppConfig().toolWeights.wilsonZ;
  const n = success + fail;
  if (n === 0) {
    return 0.5;
  }
  const p = success / n;
  const z2 = z * z;
  const denominator = 1 + z2 / n;
  const center = p + z2 / (2 * n);
  const margin = z * Math.sqrt((p * (1 - p) + z2 / (4 * n)) / n);
  return Math.max(0, (center - margin) / denominator);
}

export async function getToolWeight(tool: string): Promise<number> {
  const data = await load();
  return data[tool]?.weight ?? 0.8;
}

export async function rollbackToolScore(): Promise<boolean> {
  try {
    const backup = await fs.readFile(TOOLS_BACKUP_PATH, "utf8");
    await fs.writeFile(TOOLS_PATH, backup, "utf8");
    return true;
  } catch {
    return false;
  }
}

export async function scoreTools(
  graph: TaskGraph,
  score: number,
  metrics: ToolRunMetric[],
  rolledBack: boolean
): Promise<void> {
  const data = await load();
  const cfg = getAppConfig().toolWeights;

  for (const metric of metrics) {
    const prev = normalize(data[metric.tool]);
    const success = prev.success + (metric.success ? 1 : 0);
    const fail = prev.fail + (metric.success ? 0 : 1);
    const confidenceRate = wilsonLowerBound(success, fail);

    const nextLatency = prev.avgLatency === 0
      ? metric.latencyMs
      : prev.avgLatency * 0.8 + metric.latencyMs * 0.2;

    const rollbackCount = prev.rollback + (rolledBack ? 1 : 0);
    const rollbackPenalty = rolledBack ? cfg.rollbackPenalty : 0;

    const successStreak = metric.success ? prev.successStreak + 1 : 0;
    const coolingFactor = successStreak > cfg.coolingSuccessStreak ? cfg.coolingFactor : 1;

    const targetWeight = cfg.ewmaKeep * prev.weight + cfg.ewmaConfidence * confidenceRate;
    const nextWeight = prev.weight + (targetWeight - prev.weight) * coolingFactor - rollbackPenalty;

    data[metric.tool] = {
      weight: clampWeight(nextWeight),
      success,
      fail,
      avgLatency: Number(nextLatency.toFixed(2)),
      rollback: rollbackCount,
      runs: prev.runs + 1,
      totalScore: Number((prev.totalScore + score).toFixed(4)),
      successStreak
    };
  }

  for (const node of graph.nodes) {
    const names = node.tool.split("|").map((x) => x.trim()).filter(Boolean);
    for (const name of names) {
      if (!data[name]) {
        data[name] = normalize();
      }
    }
  }

  await save(data);
}
