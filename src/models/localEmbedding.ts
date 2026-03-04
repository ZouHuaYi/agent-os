import crypto from "node:crypto";
import { EmbeddingModel } from "./baseEmbedding";

export class LocalEmbedding implements EmbeddingModel {
  async embed(text: string): Promise<number[]> {
    const hash = crypto.createHash("sha256").update(text).digest();
    return Array.from(hash.slice(0, 32)).map((v) => v / 255);
  }
}
