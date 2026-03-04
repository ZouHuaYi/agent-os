import { BaseTool } from "./baseTool";
import { CodeExecTool } from "./builtin/codeExecTool";
import { LLMTool } from "./builtin/llmTool";
import { SearchTool } from "./builtin/searchTool";

class ToolRegistry {
  private readonly tools = new Map<string, BaseTool>();

  constructor() {
    this.register(new LLMTool());
    this.register(new SearchTool());
    this.register(new CodeExecTool());
  }

  register(tool: BaseTool): void {
    this.tools.set(tool.name, tool);
  }

  get(name: string): BaseTool {
    const tool = this.tools.get(name);
    if (!tool) {
      throw new Error(`Tool not found: ${name}`);
    }
    return tool;
  }

  has(name: string): boolean {
    return this.tools.has(name);
  }

  list(): string[] {
    return Array.from(this.tools.keys());
  }
}

export const registry = new ToolRegistry();
