import { Tokenizer } from "../baseTokenizer";
import { SimpleTokenizer } from "./simpleTokenizer";

interface OpenAICompatibleTokenizerOptions {
  baseUrl: string;
  model: string;
  apiKey?: string;
  timeoutMs: number;
}

export class OpenAICompatibleTokenizer implements Tokenizer {
  private readonly baseUrl: string;
  private readonly model: string;
  private readonly apiKey?: string;
  private readonly timeoutMs: number;
  private readonly fallback = new SimpleTokenizer();

  constructor(options: OpenAICompatibleTokenizerOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, "");
    this.model = options.model;
    this.apiKey = options.apiKey;
    this.timeoutMs = options.timeoutMs;
  }

  async countTokens(text: string): Promise<number> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await fetch(`${this.baseUrl}/tokenize`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(this.apiKey ? { Authorization: `Bearer ${this.apiKey}` } : {})
        },
        body: JSON.stringify({ model: this.model, input: text }),
        signal: controller.signal
      });

      if (!response.ok) {
        return this.fallback.countTokens(text);
      }

      const data = await response.json() as { count?: number; tokens?: unknown[] };
      if (typeof data.count === "number") {
        return data.count;
      }
      if (Array.isArray(data.tokens)) {
        return data.tokens.length;
      }
      return this.fallback.countTokens(text);
    } catch {
      return this.fallback.countTokens(text);
    } finally {
      clearTimeout(timer);
    }
  }

  async split(text: string, maxTokens: number): Promise<string[]> {
    return this.fallback.split(text, maxTokens);
  }
}
