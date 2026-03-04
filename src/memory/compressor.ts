import { readMemory, MemoryItem, MEMORY_SPEC } from "./longTerm";
import { saveVersionedData } from "../storage/versionedStore";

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
  await saveVersionedData(MEMORY_SPEC, keep);
}
