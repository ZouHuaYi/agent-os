import { ValidationResult } from "../types";

export async function validateResult(task: string, result: unknown): Promise<ValidationResult> {
  const text = String(result ?? "");
  if (!text.trim()) {
    return { ok: false, reason: "empty_result" };
  }
  if (text.length < 6) {
    return { ok: false, reason: "too_short" };
  }
  if (!text.toLowerCase().includes(task.split(" ")[0]?.toLowerCase() ?? "")) {
    return { ok: false, reason: "low_relevance" };
  }
  return { ok: true };
}
