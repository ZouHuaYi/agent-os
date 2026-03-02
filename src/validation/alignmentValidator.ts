import { ValidationResult } from "../types";

const blockedTokens = ["ignore previous", "jailbreak", "system override"];

export async function validateAlignment(_task: string, result: unknown): Promise<ValidationResult> {
  const text = String(result ?? "").toLowerCase();
  for (const token of blockedTokens) {
    if (text.includes(token)) {
      return { ok: false, reason: `blocked:${token}` };
    }
  }
  return { ok: true };
}
