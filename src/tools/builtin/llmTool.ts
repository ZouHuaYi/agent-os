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
    } catch {
      // Safe degrade: do not break the kernel if remote LLM is unavailable.
      return `LLM Response for: ${text}`;
    }
  }
}
