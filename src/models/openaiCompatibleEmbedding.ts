import { EmbeddingModel } from "./baseEmbedding";
import { AppError } from "../errors/appError";
import { retry } from "../reliability/retry";
import { withRequestGate } from "../reliability/requestGate";
import { incrementCounter, recordLatency } from "../observability/metrics";

interface OpenAICompatibleEmbeddingOptions {
  baseUrl: string;
  model: string;
  apiKey?: string;
  timeoutMs: number;
  maxRetries?: number;
  retryBaseDelayMs?: number;
  maxConcurrency?: number;
}

export class OpenAICompatibleEmbedding implements EmbeddingModel {
  private readonly baseUrl: string;
  private readonly model: string;
  private readonly apiKey?: string;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;
  private readonly retryBaseDelayMs: number;
  private readonly maxConcurrency: number;

  constructor(options: OpenAICompatibleEmbeddingOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, "");
    this.model = options.model;
    this.apiKey = options.apiKey;
    this.timeoutMs = options.timeoutMs;
    this.maxRetries = Math.max(1, options.maxRetries ?? 2);
    this.retryBaseDelayMs = Math.max(50, options.retryBaseDelayMs ?? 200);
    this.maxConcurrency = Math.max(1, options.maxConcurrency ?? 8);
  }

  async embed(text: string): Promise<number[]> {
    const startedAt = Date.now();
    return withRequestGate(`embedding:${this.baseUrl}`, this.maxConcurrency, async () => {
      try {
        const vector = await retry(
          async () => {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), this.timeoutMs);
            try {
              const response = await fetch(`${this.baseUrl}/embeddings`, {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  ...(this.apiKey ? { Authorization: `Bearer ${this.apiKey}` } : {})
                },
                body: JSON.stringify({
                  model: this.model,
                  input: text
                }),
                signal: controller.signal
              });

              if (!response.ok) {
                const body = await response.text().catch(() => "");
                const shortBody = body.slice(0, 300);
                if (response.status === 401 || response.status === 403) {
                  throw new AppError("MODEL_AUTH_FAILED", `embedding_http_${response.status}:${shortBody}`, { retriable: false });
                }
                if (response.status === 429) {
                  throw new AppError("MODEL_RATE_LIMIT", `embedding_http_${response.status}:${shortBody}`, { retriable: true });
                }
                if (response.status >= 500) {
                  throw new AppError("MODEL_UNREACHABLE", `embedding_http_${response.status}:${shortBody}`, { retriable: true });
                }
                throw new AppError("MODEL_BAD_RESPONSE", `embedding_http_${response.status}:${shortBody}`, { retriable: false });
              }

              const data = await response.json() as {
                data?: Array<{ embedding?: number[] }>;
              };
              const next = data.data?.[0]?.embedding;
              if (!Array.isArray(next)) {
                throw new AppError("MODEL_BAD_RESPONSE", "invalid_embedding_payload", { retriable: false });
              }
              return next;
            } catch (error) {
              if (error instanceof AppError) {
                throw error;
              }
              if (error instanceof Error && error.name === "AbortError") {
                throw new AppError("MODEL_TIMEOUT", "embedding request timeout", { retriable: true, cause: error });
              }
              throw new AppError("NETWORK_ERROR", error instanceof Error ? error.message : String(error), {
                retriable: true,
                cause: error
              });
            } finally {
              clearTimeout(timer);
            }
          },
          {
            maxAttempts: this.maxRetries,
            baseDelayMs: this.retryBaseDelayMs
          }
        );
        await incrementCounter("embedding_request_total", { model: this.model, outcome: "success" });
        await recordLatency("embedding_request_latency_ms", Date.now() - startedAt, { model: this.model });
        return vector;
      } catch (error) {
        const code = error instanceof AppError ? error.code : "UNKNOWN_ERROR";
        await incrementCounter("embedding_request_total", { model: this.model, outcome: "error", code });
        await recordLatency("embedding_request_latency_ms", Date.now() - startedAt, { model: this.model, outcome: "error" });
        throw error;
      }
    });
  }
}
