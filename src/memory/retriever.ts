import { embed } from "./embeddingService";
import { VectorStore, VectorSearchItem } from "./vectorStore";

const store = new VectorStore();

export async function retrieveRelevant(task: string, topK = 3): Promise<VectorSearchItem[]> {
  const vec = await embed(task);
  return store.search(vec, topK);
}
