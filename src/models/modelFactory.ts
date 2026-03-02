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

export function getLLMClient(): LLM {
  if (llmSingleton) {
    return llmSingleton;
  }

  const cfg = getAppConfig().models.llm;
  if (cfg.provider === "openai_compatible" && cfg.baseUrl) {
    llmSingleton = new OpenAICompatibleLLM({
      baseUrl: cfg.baseUrl,
      model: cfg.model,
      apiKey: envOrUndefined(cfg.apiKeyEnv),
      timeoutMs: cfg.timeoutMs
    });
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
      apiKey: envOrUndefined(cfg.apiKeyEnv),
      timeoutMs: cfg.timeoutMs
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
      apiKey: envOrUndefined(cfg.apiKeyEnv),
      timeoutMs: cfg.timeoutMs
    });
    return tokenizerSingleton;
  }

  tokenizerSingleton = new SimpleTokenizer();
  return tokenizerSingleton;
}
