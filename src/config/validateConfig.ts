import { AppError } from "../errors/appError";
import { AppConfig } from "./appConfig";

function validHttpUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

export interface ConfigValidationResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
}

export function validateConfig(config: AppConfig): ConfigValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (config.storage.provider !== "file" && config.storage.provider !== "sqlite") {
    errors.push("storage.provider must be either 'file' or 'sqlite'");
  }
  if (config.storage.provider === "sqlite" && !config.storage.sqlitePath.trim()) {
    errors.push("storage.sqlitePath is required when storage.provider=sqlite");
  }

  if (config.models.llm.provider === "openai_compatible") {
    if (!config.models.llm.baseUrl || !validHttpUrl(config.models.llm.baseUrl)) {
      errors.push("models.llm.baseUrl must be a valid http/https URL for openai_compatible provider");
    }
    if (!config.models.llm.model.trim()) {
      errors.push("models.llm.model is required for openai_compatible provider");
    }
  }

  if (config.models.embedding.provider === "openai_compatible") {
    if (!config.models.embedding.baseUrl || !validHttpUrl(config.models.embedding.baseUrl)) {
      errors.push("models.embedding.baseUrl must be a valid http/https URL for openai_compatible provider");
    }
    if (!config.models.embedding.model.trim()) {
      errors.push("models.embedding.model is required for openai_compatible provider");
    }
  }

  if (config.models.llm.timeoutMs < 1000) {
    warnings.push("models.llm.timeoutMs is very low (<1000ms), likely to cause unstable failures");
  }
  if (config.models.embedding.timeoutMs < 1000) {
    warnings.push("models.embedding.timeoutMs is very low (<1000ms), likely to cause unstable failures");
  }

  if (config.skills.budget.maxSingleCallCost > config.skills.budget.taskBudget) {
    errors.push("skills.budget.maxSingleCallCost must be <= skills.budget.taskBudget");
  }

  if (config.skills.permissions.defaultAllow && config.skills.permissions.allowlist.length === 0) {
    warnings.push("skills.permissions.defaultAllow=true with empty allowlist is permissive; consider allowlist-first");
  }

  if (config.memory.pipeline.resultMinLength >= config.memory.pipeline.resultMaxLength) {
    errors.push("memory.pipeline.resultMinLength must be less than resultMaxLength");
  }

  if (config.validation.semanticSimilarityThreshold < 0 || config.validation.semanticSimilarityThreshold > 1) {
    errors.push("validation.semanticSimilarityThreshold must be between 0 and 1");
  }

  if (config.drift.semanticThreshold < config.drift.tolerableSemanticThreshold) {
    errors.push("drift.semanticThreshold should be >= drift.tolerableSemanticThreshold");
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings
  };
}

export function assertConfigValid(config: AppConfig): void {
  const result = validateConfig(config);
  if (!result.ok) {
    throw new AppError("CONFIG_INVALID", `Config validation failed: ${result.errors.join("; ")}`, {
      details: { errors: result.errors, warnings: result.warnings }
    });
  }
}
