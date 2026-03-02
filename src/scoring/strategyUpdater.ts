import path from "node:path";
import fs from "node:fs/promises";
import { StrategyName } from "../types";
import { isStrategyAvailable } from "../execution/circuitBreaker";
import { getAppConfig } from "../config/appConfig";

const STRATEGIES_PATH = path.resolve(process.cwd(), "storage/strategies.json");
const STRATEGIES_BACKUP_PATH = path.resolve(process.cwd(), "storage/strategies.last.json");

interface StrategyNode {
  weight: number;
  runs: number;
  totalScore: number;
  lastScore: number;
}

interface StrategyState {
  memoryWriteThreshold: number;
  recentScores: number[];
  strategies: Record<StrategyName, StrategyNode>;
}

export interface StrategyContext {
  task: string;
  difficulty: "low" | "medium" | "high";
  requiredTools: string[];
}

const DEFAULT_STATE: StrategyState = {
  memoryWriteThreshold: 0.6,
  recentScores: [],
  strategies: {
    simple: { weight: 0.7, runs: 0, totalScore: 0, lastScore: 0 },
    search_then_llm: { weight: 0.6, runs: 0, totalScore: 0, lastScore: 0 }
  }
};

function clampWeight(weight: number): number {
  if (weight < 0.05) {
    return 0.05;
  }
  if (weight > 0.99) {
    return 0.99;
  }
  return Number(weight.toFixed(4));
}

function normalize(raw: unknown): StrategyState {
  const value = raw as Partial<StrategyState> & Record<string, unknown>;

  if (value && !value.strategies) {
    return {
      ...DEFAULT_STATE,
      memoryWriteThreshold: typeof value.memoryWriteThreshold === "number"
        ? value.memoryWriteThreshold
        : DEFAULT_STATE.memoryWriteThreshold,
      recentScores: Array.isArray(value.recentScores)
        ? (value.recentScores as number[]).slice(-20)
        : []
    };
  }

  const strategies = value?.strategies as Partial<Record<StrategyName, Partial<StrategyNode>>> | undefined;
  const simple = strategies?.simple;
  const searchThen = strategies?.search_then_llm;

  return {
    memoryWriteThreshold: typeof value?.memoryWriteThreshold === "number"
      ? value.memoryWriteThreshold
      : DEFAULT_STATE.memoryWriteThreshold,
    recentScores: Array.isArray(value?.recentScores)
      ? ((value.recentScores as number[]).slice(-20))
      : [],
    strategies: {
      simple: {
        weight: typeof simple?.weight === "number" ? simple.weight : DEFAULT_STATE.strategies.simple.weight,
        runs: simple?.runs ?? 0,
        totalScore: simple?.totalScore ?? 0,
        lastScore: simple?.lastScore ?? 0
      },
      search_then_llm: {
        weight: typeof searchThen?.weight === "number" ? searchThen.weight : DEFAULT_STATE.strategies.search_then_llm.weight,
        runs: searchThen?.runs ?? 0,
        totalScore: searchThen?.totalScore ?? 0,
        lastScore: searchThen?.lastScore ?? 0
      }
    }
  };
}

async function load(): Promise<StrategyState> {
  try {
    const raw = await fs.readFile(STRATEGIES_PATH, "utf8");
    return normalize(JSON.parse(raw));
  } catch {
    return DEFAULT_STATE;
  }
}

async function save(state: StrategyState): Promise<void> {
  try {
    const previous = await fs.readFile(STRATEGIES_PATH, "utf8");
    await fs.writeFile(STRATEGIES_BACKUP_PATH, previous, "utf8");
  } catch {
    // ignore first-write backup errors
  }
  await fs.writeFile(STRATEGIES_PATH, JSON.stringify(state, null, 2), "utf8");
}

export async function rollbackStrategyState(): Promise<boolean> {
  try {
    const backup = await fs.readFile(STRATEGIES_BACKUP_PATH, "utf8");
    await fs.writeFile(STRATEGIES_PATH, backup, "utf8");
    return true;
  } catch {
    return false;
  }
}

export async function chooseStrategy(context: StrategyContext): Promise<StrategyName> {
  const state = await load();
  const baseCandidates: StrategyName[] = [];
  const needsSearch = context.requiredTools.includes("search");

  if (needsSearch) {
    baseCandidates.push("search_then_llm");
  } else {
    baseCandidates.push("simple", "search_then_llm");
  }

  const availability = await Promise.all(
    baseCandidates.map(async (name) => ({
      name,
      available: await isStrategyAvailable(name),
      weight: state.strategies[name].weight
    }))
  );

  const availableCandidates = availability.filter((x) => x.available);
  const source = availableCandidates.length > 0 ? availableCandidates : availability;

  source.sort((a, b) => b.weight - a.weight);
  return source[0].name;
}

export async function updateStrategy(strategy: StrategyName, score: number): Promise<void> {
  const state = await load();
  const cfg = getAppConfig().strategy;

  const nextRecent = [...state.recentScores, score].slice(-20);
  const avg = nextRecent.reduce((sum, n) => sum + n, 0) / Math.max(nextRecent.length, 1);
  const nextThreshold = avg < cfg.thresholdLow ? cfg.memoryWriteThresholdLow : cfg.memoryWriteThresholdHigh;

  const target = state.strategies[strategy];
  const nextWeight = clampWeight(target.weight * cfg.weightKeep + score * cfg.weightScore);

  state.strategies[strategy] = {
    weight: nextWeight,
    runs: target.runs + 1,
    totalScore: Number((target.totalScore + score).toFixed(4)),
    lastScore: Number(score.toFixed(4))
  };
  state.memoryWriteThreshold = nextThreshold;
  state.recentScores = nextRecent;

  await save(state);
}

export async function getMemoryWriteThreshold(defaultValue = 0.6): Promise<number> {
  const state = await load();
  return state.memoryWriteThreshold ?? defaultValue;
}
