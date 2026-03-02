import { BaseTool, ToolRunOptions } from "../baseTool";

export class LLMTool extends BaseTool {
  readonly name = "llm";

  async run(input: unknown, _options: ToolRunOptions): Promise<unknown> {
    const text = String(input);
    return `LLM Response for: ${text}`;
  }
}
