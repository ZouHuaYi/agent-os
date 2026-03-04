import { BaseTool, ToolRunOptions } from "../baseTool";
import { getAppConfig } from "../../config/appConfig";
import { getLLMClient } from "../../models/modelFactory";

export class LLMTool extends BaseTool {
  readonly name = "llm";

  async run(input: unknown, options: ToolRunOptions): Promise<unknown> {
    const text = String(input ?? "");
    const cfg = getAppConfig().models.llm;
    const llm = getLLMClient();

    try {
      return await llm.generate({
        prompt: text,
        temperature: cfg.temperature,
        maxTokens: cfg.maxTokens,
        timeoutMs: Math.min(options.timeout, cfg.timeoutMs)
      });
    } catch (error) {
      // For real-model test phase, fail fast if remote provider is configured.
      if (cfg.provider === "openai_compatible") {
        throw error;
      }
      return `LLM Response for: ${text}`;
    }
  }
}
