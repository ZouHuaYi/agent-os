import { simpleEmbedding } from "../utils/embedding";

export interface VectorItem {
  id: string;
  text: string;
  vector: number[];
}

export class InMemoryVectorStore {
  private items: VectorItem[] = [];

  add(id: string, text: string): void {
    this.items.push({ id, text, vector: simpleEmbedding(text) });
  }

  search(query: string, topK = 3): VectorItem[] {
    const q = simpleEmbedding(query);
    const scored = this.items.map((item) => ({
      item,
      score: dot(item.vector, q)
    }));
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, topK).map((x) => x.item);
  }
}

function dot(a: number[], b: number[]): number {
  return a.reduce((sum, v, idx) => sum + v * (b[idx] ?? 0), 0);
}
