import path from "node:path";
import { loadVersionedData, saveVersionedData } from "../storage/versionedStore";
import { getAppConfig } from "../config/appConfig";

const MEMORY_PATH = path.resolve(process.cwd(), "storage/memory.json");
const MEMORY_BACKUP_PATH = path.resolve(process.cwd(), "storage/memory.last.json");

export interface MemoryItem {
  task: string;
  result: unknown;
  score: number;
  time: number;
  priority?: number;
  expiresAt?: number;
  summary?: string;
}

export const MEMORY_SPEC = {
  path: MEMORY_PATH,
  backupPath: MEMORY_BACKUP_PATH,
  schema: "agentos.memory",
  version: 1,
  defaultData: [] as MemoryItem[]
};

export async function readMemory(): Promise<MemoryItem[]> {
  const now = Date.now();
  const data = await loadVersionedData(MEMORY_SPEC);
  const alive = data.filter((item) => (item.expiresAt ?? Number.MAX_SAFE_INTEGER) > now);
  if (alive.length !== data.length) {
    await saveVersionedData(MEMORY_SPEC, alive);
  }
  return alive;
}

export async function writeMemory(task: string, result: unknown, score: number): Promise<void> {
  const old = await readMemory();
  const ttlDays = Math.max(1, getAppConfig().memory.pipeline.ttlDays);
  old.push({
    task,
    result,
    score,
    time: Date.now(),
    priority: Number(score.toFixed(4)),
    expiresAt: Date.now() + ttlDays * 24 * 60 * 60 * 1000
  });
  await saveVersionedData(MEMORY_SPEC, old);
}
