import { BaseTool, ToolRunOptions } from "../baseTool";

export class CodeExecTool extends BaseTool {
  readonly name = "codeExec";

  async run(input: unknown, _options: ToolRunOptions): Promise<unknown> {
    return {
      executed: true,
      input
    };
  }
}
