import { BaseTool, ToolRunOptions } from "../baseTool";

export class SearchTool extends BaseTool {
  readonly name = "search";

  async run(input: unknown, _options: ToolRunOptions): Promise<unknown> {
    return {
      query: String(input),
      hits: [
        "Result A",
        "Result B"
      ]
    };
  }
}
