import path from "node:path";
import fs from "node:fs/promises";
import { readMemory, MemoryItem } from "./longTerm";

const MEMORY_PATH = path.resolve(process.cwd(), "storage/memory.json");

function summarize(item: MemoryItem): string {
  const text = String(item.result ?? "");
  return text.slice(0, 120);
}

export async function compressMemoryIfNeeded(maxItems = 50): Promise<void> {
  const memory = await readMemory();
  if (memory.length <= maxItems) {
    return;
  }
  const keep = memory.slice(-maxItems).map((item) => ({
    ...item,
    summary: item.summary ?? summarize(item),
    result: String(item.result ?? "").slice(0, 400)
  }));
  await fs.writeFile(MEMORY_PATH, JSON.stringify(keep, null, 2), "utf8");
}
