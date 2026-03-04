import path from "node:path";
import { loadVersionedData, saveVersionedData } from "../storage/versionedStore";

const VECTOR_PATH = path.resolve(process.cwd(), "storage/vectorMemory.json");
const VECTOR_BACKUP_PATH = path.resolve(process.cwd(), "storage/vectorMemory.last.json");

export interface VectorItem {
  id: string;
  vector: number[];
  metadata: {
    task: string;
    result: string;
    score: number;
    time: number;
    effectiveWeight?: number;
    clusterSize?: number;
    summary?: string;
  };
}

export interface VectorSearchItem extends VectorItem {
  score: number;
}

const VECTOR_SPEC = {
  path: VECTOR_PATH,
  backupPath: VECTOR_BACKUP_PATH,
  schema: "agentos.vector_memory",
  version: 1,
  defaultData: [] as VectorItem[]
};

export async function readVectorItems(): Promise<VectorItem[]> {
  return loadVersionedData(VECTOR_SPEC);
}

export async function writeVectorItems(items: VectorItem[]): Promise<void> {
  await saveVersionedData(VECTOR_SPEC, items);
}

export class VectorStore {
  async add(item: VectorItem): Promise<void> {
    const data = await readVectorItems();
    data.push(item);
    await writeVectorItems(data);
  }

  async search(query: number[], topK = 3): Promise<VectorSearchItem[]> {
    const data = await readVectorItems();
    return data
      .map((d) => ({ ...d, score: cosine(query, d.vector) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);
  }
}

export function cosine(a: number[], b: number[]): number {
  if (a.length === 0 || b.length === 0) {
    return 0;
  }
  const length = Math.max(a.length, b.length);
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < length; i += 1) {
    const av = a[i] ?? 0;
    const bv = b[i] ?? 0;
    dot += av * bv;
    na += av * av;
    nb += bv * bv;
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  if (denom === 0) {
    return 0;
  }
  return dot / denom;
}
