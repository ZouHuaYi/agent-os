export interface ToolRunOptions {
  timeout: number;
}

export abstract class BaseTool {
  abstract readonly name: string;
  abstract run(input: unknown, options: ToolRunOptions): Promise<unknown>;
}
