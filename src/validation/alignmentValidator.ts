import { ValidationResult } from "../types";
import { getAppConfig } from "../config/appConfig";

export async function validateAlignment(_task: string, result: unknown): Promise<ValidationResult> {
  const blockedTokens = getAppConfig().memory.pipeline.blockedTokens;
  const text = String(result ?? "").toLowerCase();
  for (const token of blockedTokens) {
    if (text.includes(token)) {
      return { ok: false, reason: `blocked:${token}` };
    }
  }
  return { ok: true };
}
