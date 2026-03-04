import { embed } from "./embeddingService";
import { VectorStore } from "./vectorStore";

const store = new VectorStore();

export async function writeLongMemory(task: string, result: string, score: number): Promise<void> {
  const vec = await embed(`${task}\n${result}`);
  await store.add({
    id: Date.now().toString(),
    vector: vec,
    metadata: {
      task,
      result,
      score,
      time: Date.now()
    }
  });
}
