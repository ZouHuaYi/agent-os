import crypto from "node:crypto";
import { getEmbeddingClient } from "../models/modelFactory";

function localFallback(text: string): number[] {
  const hash = crypto.createHash("sha256").update(text).digest();
  return Array.from(hash.slice(0, 32)).map((v) => v / 255);
}

export async function embed(text: string): Promise<number[]> {
  try {
    return await getEmbeddingClient().embed(text);
  } catch {
    return localFallback(text);
  }
}
