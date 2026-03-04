import { getAppConfig } from "../config/appConfig";
import { EmbeddingModel } from "./baseEmbedding";
import { LLM } from "./baseLLM";
import { Tokenizer } from "./baseTokenizer";
import { LocalEmbedding } from "./localEmbedding";
import { LocalLLM } from "./localLLM";
import { OpenAICompatibleEmbedding } from "./openaiCompatibleEmbedding";
import { OpenAICompatibleLLM } from "./openaiCompatibleLLM";
import { OpenAICompatibleTokenizer } from "./tokenizer/openaiCompatibleTokenizer";
import { SimpleTokenizer } from "./tokenizer/simpleTokenizer";
import { AppError } from "../errors/appError";
import { incrementCounter } from "../observability/metrics";

let llmSingleton: LLM | null = null;
let embeddingSingleton: EmbeddingModel | null = null;
let tokenizerSingleton: Tokenizer | null = null;

function envOrUndefined(name?: string): string | undefined {
  if (!name) {
    return undefined;
  }
  const value = process.env[name];
  return value && value.trim().length > 0 ? value : undefined;
}

function looksLikeApiKey(raw?: string): boolean {
  if (!raw) {
    return false;
  }
  return /^sk-[A-Za-z0-9_-]{10,}/.test(raw.trim());
}

function resolveApiKey(apiKey: string | undefined, apiKeyEnv: string): string | undefined {
  const direct = apiKey?.trim();
  if (direct) {
    return direct;
  }

  const envValue = envOrUndefined(apiKeyEnv);
  if (envValue) {
    return envValue;
  }

  // Backward compatibility: user may place raw key in apiKeyEnv.
  if (looksLikeApiKey(apiKeyEnv)) {
    return apiKeyEnv.trim();
  }

  // Some OpenAI-compatible local servers do not require API key.
  return undefined;
}

class FallbackLLM implements LLM {
  constructor(private readonly primary: LLM, private readonly backup: LLM) {}

  async generate(input: import("./baseLLM").LLMGenerateInput): Promise<string> {
    try {
      return await this.primary.generate(input);
    } catch (error) {
      const appError = error instanceof AppError ? error : null;
      if (appError && !appError.retriable && appError.code !== "MODEL_UNREACHABLE" && appError.code !== "NETWORK_ERROR") {
        throw error;
      }
      await incrementCounter("llm_fallback_activated_total");
      return this.backup.generate(input);
    }
  }
}

export function getLLMClient(): LLM {
  if (llmSingleton) {
    return llmSingleton;
  }

  const cfg = getAppConfig().models.llm;
  if (cfg.provider === "openai_compatible" && cfg.baseUrl) {
    const primary = new OpenAICompatibleLLM({
      baseUrl: cfg.baseUrl,
      model: cfg.model,
      apiKey: resolveApiKey(cfg.apiKey, cfg.apiKeyEnv),
      timeoutMs: cfg.timeoutMs,
      maxRetries: cfg.maxRetries,
      retryBaseDelayMs: cfg.retryBaseDelayMs,
      maxConcurrency: cfg.maxConcurrency
    });

    if (cfg.backupBaseUrl && cfg.backupModel) {
      const backup = new OpenAICompatibleLLM({
        baseUrl: cfg.backupBaseUrl,
        model: cfg.backupModel,
        apiKey: resolveApiKey(cfg.apiKey, cfg.apiKeyEnv),
        timeoutMs: cfg.timeoutMs,
        maxRetries: cfg.maxRetries,
        retryBaseDelayMs: cfg.retryBaseDelayMs,
        maxConcurrency: cfg.maxConcurrency
      });
      llmSingleton = new FallbackLLM(primary, backup);
      return llmSingleton;
    }

    llmSingleton = primary;
    return llmSingleton;
  }

  llmSingleton = new LocalLLM();
  return llmSingleton;
}

export function getEmbeddingClient(): EmbeddingModel {
  if (embeddingSingleton) {
    return embeddingSingleton;
  }

  const cfg = getAppConfig().models.embedding;
  if (cfg.provider === "openai_compatible" && cfg.baseUrl) {
    embeddingSingleton = new OpenAICompatibleEmbedding({
      baseUrl: cfg.baseUrl,
      model: cfg.model,
      apiKey: resolveApiKey(cfg.apiKey, cfg.apiKeyEnv),
      timeoutMs: cfg.timeoutMs,
      maxRetries: cfg.maxRetries,
      retryBaseDelayMs: cfg.retryBaseDelayMs,
      maxConcurrency: cfg.maxConcurrency
    });
    return embeddingSingleton;
  }

  embeddingSingleton = new LocalEmbedding();
  return embeddingSingleton;
}

export function getTokenizerClient(): Tokenizer {
  if (tokenizerSingleton) {
    return tokenizerSingleton;
  }

  const cfg = getAppConfig().models.tokenizer;
  if (cfg.provider === "openai_compatible" && cfg.baseUrl) {
    tokenizerSingleton = new OpenAICompatibleTokenizer({
      baseUrl: cfg.baseUrl,
      model: cfg.model,
      apiKey: resolveApiKey(cfg.apiKey, cfg.apiKeyEnv),
      timeoutMs: cfg.timeoutMs
    });
    return tokenizerSingleton;
  }

  tokenizerSingleton = new SimpleTokenizer();
  return tokenizerSingleton;
}
