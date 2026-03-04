import { LLM, LLMGenerateInput } from "./baseLLM";
import { AppError } from "../errors/appError";
import { retry } from "../reliability/retry";
import { withRequestGate } from "../reliability/requestGate";
import { incrementCounter, recordLatency } from "../observability/metrics";

interface OpenAICompatibleOptions {
  baseUrl: string;
  model: string;
  apiKey?: string;
  timeoutMs: number;
  maxRetries?: number;
  retryBaseDelayMs?: number;
  maxConcurrency?: number;
}

export class OpenAICompatibleLLM implements LLM {
  private readonly baseUrl: string;
  private readonly model: string;
  private readonly apiKey?: string;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;
  private readonly retryBaseDelayMs: number;
  private readonly maxConcurrency: number;

  constructor(options: OpenAICompatibleOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, "");
    this.model = options.model;
    this.apiKey = options.apiKey;
    this.timeoutMs = options.timeoutMs;
    this.maxRetries = Math.max(1, options.maxRetries ?? 2);
    this.retryBaseDelayMs = Math.max(50, options.retryBaseDelayMs ?? 200);
    this.maxConcurrency = Math.max(1, options.maxConcurrency ?? 6);
  }

  async generate(input: LLMGenerateInput): Promise<string> {
    const startedAt = Date.now();
    const timeoutMs = input.timeoutMs ?? this.timeoutMs;

    return withRequestGate(`llm:${this.baseUrl}`, this.maxConcurrency, async () => {
      try {
        const result = await retry(
          async () => {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), timeoutMs);
            try {
              const response = await fetch(`${this.baseUrl}/chat/completions`, {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  ...(this.apiKey ? { Authorization: `Bearer ${this.apiKey}` } : {})
                },
                body: JSON.stringify({
                  model: this.model,
                  temperature: input.temperature,
                  max_tokens: input.maxTokens,
                  messages: [
                    ...(input.system ? [{ role: "system", content: input.system }] : []),
                    { role: "user", content: input.prompt }
                  ]
                }),
                signal: controller.signal
              });

              if (!response.ok) {
                const body = await response.text().catch(() => "");
                const shortBody = body.slice(0, 300);
                if (response.status === 401 || response.status === 403) {
                  throw new AppError("MODEL_AUTH_FAILED", `llm_http_${response.status}:${shortBody}`, { retriable: false });
                }
                if (response.status === 429) {
                  throw new AppError("MODEL_RATE_LIMIT", `llm_http_${response.status}:${shortBody}`, { retriable: true });
                }
                if (response.status >= 500) {
                  throw new AppError("MODEL_UNREACHABLE", `llm_http_${response.status}:${shortBody}`, { retriable: true });
                }
                throw new AppError("MODEL_BAD_RESPONSE", `llm_http_${response.status}:${shortBody}`, { retriable: false });
              }

              const data = await response.json() as {
                choices?: Array<{ message?: { content?: string | null } }>;
              };
              const content = data.choices?.[0]?.message?.content;
              if (typeof content !== "string") {
                throw new AppError("MODEL_BAD_RESPONSE", "llm payload missing choices[0].message.content", { retriable: false });
              }
              return content;
            } catch (error) {
              if (error instanceof AppError) {
                throw error;
              }
              if (error instanceof Error && error.name === "AbortError") {
                throw new AppError("MODEL_TIMEOUT", "llm request timeout", { retriable: true, cause: error });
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
        await incrementCounter("llm_request_total", { model: this.model, outcome: "success" });
        await recordLatency("llm_request_latency_ms", Date.now() - startedAt, { model: this.model });
        return result;
      } catch (error) {
        const code = error instanceof AppError ? error.code : "UNKNOWN_ERROR";
        await incrementCounter("llm_request_total", { model: this.model, outcome: "error", code });
        await recordLatency("llm_request_latency_ms", Date.now() - startedAt, { model: this.model, outcome: "error" });
        throw error;
      }
    });
  }
}
