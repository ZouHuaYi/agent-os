import path from "node:path";
import fs from "node:fs/promises";
import { getAppConfig } from "../config/appConfig";

const BREAKER_PATH = path.resolve(process.cwd(), "storage/circuitBreakers.json");
const BREAKER_BACKUP_PATH = path.resolve(process.cwd(), "storage/circuitBreakers.last.json");

type Scope = "tools" | "strategies";

interface BreakerEntry {
  failStreak: number;
  openedCount: number;
  lastFailureAt: number;
  openUntil: number;
}

interface BreakerState {
  tools: Record<string, BreakerEntry>;
  strategies: Record<string, BreakerEntry>;
}

const DEFAULT_ENTRY: BreakerEntry = {
  failStreak: 0,
  openedCount: 0,
  lastFailureAt: 0,
  openUntil: 0
};

const DEFAULT_STATE: BreakerState = {
  tools: {},
  strategies: {}
};

function getConfig(scope: Scope): { threshold: number; openMs: number } {
  const cfg = getAppConfig().circuitBreaker;
  if (scope === "tools") {
    return {
      threshold: cfg.tools.threshold,
      openMs: cfg.tools.openMs
    };
  }
  return {
    threshold: cfg.strategies.threshold,
    openMs: cfg.strategies.openMs
  };
}

async function load(): Promise<BreakerState> {
  try {
    const raw = await fs.readFile(BREAKER_PATH, "utf8");
    const parsed = JSON.parse(raw) as Partial<BreakerState>;
    return {
      tools: parsed.tools ?? {},
      strategies: parsed.strategies ?? {}
    };
  } catch {
    return DEFAULT_STATE;
  }
}

async function save(state: BreakerState): Promise<void> {
  try {
    const previous = await fs.readFile(BREAKER_PATH, "utf8");
    await fs.writeFile(BREAKER_BACKUP_PATH, previous, "utf8");
  } catch {
    // ignore first-write backup failures
  }
  await fs.writeFile(BREAKER_PATH, JSON.stringify(state, null, 2), "utf8");
}

function getEntry(state: BreakerState, scope: Scope, name: string): BreakerEntry {
  const map = scope === "tools" ? state.tools : state.strategies;
  return map[name] ?? { ...DEFAULT_ENTRY };
}

function setEntry(state: BreakerState, scope: Scope, name: string, entry: BreakerEntry): void {
  if (scope === "tools") {
    state.tools[name] = entry;
    return;
  }
  state.strategies[name] = entry;
}

function isOpenNow(entry: BreakerEntry, now: number): boolean {
  return entry.openUntil > now;
}

export async function isToolAvailable(name: string, now = Date.now()): Promise<boolean> {
  const state = await load();
  const entry = getEntry(state, "tools", name);
  return !isOpenNow(entry, now);
}

export async function isStrategyAvailable(name: string, now = Date.now()): Promise<boolean> {
  const state = await load();
  const entry = getEntry(state, "strategies", name);
  return !isOpenNow(entry, now);
}

async function recordResult(scope: Scope, name: string, success: boolean, now = Date.now()): Promise<void> {
  const state = await load();
  const cfg = getConfig(scope);
  const current = getEntry(state, scope, name);

  if (success) {
    const next: BreakerEntry = {
      ...current,
      failStreak: 0,
      openUntil: 0
    };
    setEntry(state, scope, name, next);
    await save(state);
    return;
  }

  const failStreak = current.failStreak + 1;
  const shouldOpen = failStreak >= cfg.threshold;
  const next: BreakerEntry = {
    failStreak,
    openedCount: current.openedCount + (shouldOpen ? 1 : 0),
    lastFailureAt: now,
    openUntil: shouldOpen ? now + cfg.openMs : current.openUntil
  };
  setEntry(state, scope, name, next);
  await save(state);
}

export async function recordToolResult(name: string, success: boolean, now = Date.now()): Promise<void> {
  await recordResult("tools", name, success, now);
}

export async function recordStrategyResult(name: string, success: boolean, now = Date.now()): Promise<void> {
  await recordResult("strategies", name, success, now);
}
