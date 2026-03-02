import path from "node:path";
import fs from "node:fs/promises";

const STRATEGIES_PATH = path.resolve(process.cwd(), "storage/strategies.json");

interface StrategyState {
  memoryWriteThreshold: number;
  recentScores: number[];
}

async function load(): Promise<StrategyState> {
  try {
    const raw = await fs.readFile(STRATEGIES_PATH, "utf8");
    return JSON.parse(raw) as StrategyState;
  } catch {
    return {
      memoryWriteThreshold: 0.6,
      recentScores: []
    };
  }
}

export async function updateStrategy(score: number): Promise<void> {
  const state = await load();
  const recent = [...state.recentScores, score].slice(-20);
  const avg = recent.reduce((sum, n) => sum + n, 0) / Math.max(recent.length, 1);
  const nextThreshold = avg < 0.5 ? 0.7 : 0.6;
  const next: StrategyState = {
    memoryWriteThreshold: nextThreshold,
    recentScores: recent
  };
  await fs.writeFile(STRATEGIES_PATH, JSON.stringify(next, null, 2), "utf8");
}

export async function getMemoryWriteThreshold(defaultValue = 0.6): Promise<number> {
  const state = await load();
  return state.memoryWriteThreshold ?? defaultValue;
}
