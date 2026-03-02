import { ValidationResult } from "../types";
import { embed } from "../memory/embeddingService";
import { cosine } from "../memory/vectorStore";
import { getAppConfig } from "../config/appConfig";

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((x) => x.length >= 2);
}

function keywordOverlap(task: string, result: string): number {
  const taskTokens = new Set(tokenize(task));
  if (taskTokens.size === 0) {
    return 0;
  }

  const resultTokens = new Set(tokenize(result));
  let hit = 0;
  for (const t of taskTokens) {
    if (resultTokens.has(t)) {
      hit += 1;
    }
  }

  return hit / taskTokens.size;
}

export async function validateResult(task: string, result: unknown): Promise<ValidationResult> {
  const text = String(result ?? "");
  if (!text.trim()) {
    return { ok: false, reason: "empty_result" };
  }
  if (text.length < 6) {
    return { ok: false, reason: "too_short" };
  }

  const cfg = getAppConfig().validation;

  try {
    const [taskVec, resultVec] = await Promise.all([embed(task), embed(text)]);
    const similarity = cosine(taskVec, resultVec);
    if (similarity < cfg.semanticSimilarityThreshold) {
      return { ok: false, reason: `low_relevance:${similarity.toFixed(3)}` };
    }
    return { ok: true };
  } catch {
    const overlap = keywordOverlap(task, text);
    if (overlap < cfg.minKeywordOverlap) {
      return { ok: false, reason: `low_relevance_fallback:${overlap.toFixed(3)}` };
    }
    return { ok: true };
  }
}
