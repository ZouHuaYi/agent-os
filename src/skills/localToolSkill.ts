import { BaseTool, ToolRunOptions } from "../tools/baseTool";
import { Skill, SkillContext, SkillGroup, SkillResult } from "./types";
import { hasDispatchToken } from "./dispatchGuard";

export class LocalToolSkill implements Skill {
  readonly id: string;
  readonly description: string;
  readonly group: SkillGroup;
  readonly costWeight: number;

  constructor(tool: BaseTool, description: string, group: SkillGroup, costWeight = 1) {
    this.id = tool.name;
    this.description = description;
    this.group = group;
    this.costWeight = costWeight;
    this.tool = tool;
  }

  private readonly tool: BaseTool;

  async execute(input: unknown, context: SkillContext): Promise<SkillResult> {
    if (!hasDispatchToken(context)) {
      return {
        success: false,
        output: null,
        cost: 0,
        error: "Skill execution denied: must be invoked via SkillManager"
      };
    }

    try {
      const options: ToolRunOptions = { timeout: context.timeout };
      const output = await this.tool.run(input, options);
      return {
        success: true,
        output,
        cost: 1
      };
    } catch (error) {
      return {
        success: false,
        output: null,
        cost: 0,
        error: error instanceof Error ? error.message : String(error)
      };
    }
  }
}
