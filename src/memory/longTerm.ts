import path from "node:path";
import fs from "node:fs/promises";

const MEMORY_PATH = path.resolve(process.cwd(), "storage/memory.json");

export interface MemoryItem {
  task: string;
  result: unknown;
  score: number;
  time: number;
  summary?: string;
}

export async function readMemory(): Promise<MemoryItem[]> {
  try {
    const raw = await fs.readFile(MEMORY_PATH, "utf8");
    return JSON.parse(raw) as MemoryItem[];
  } catch {
    return [];
  }
}

export async function writeMemory(task: string, result: unknown, score: number): Promise<void> {
  const old = await readMemory();
  old.push({
    task,
    result,
    score,
    time: Date.now()
  });
  await fs.writeFile(MEMORY_PATH, JSON.stringify(old, null, 2), "utf8");
}
