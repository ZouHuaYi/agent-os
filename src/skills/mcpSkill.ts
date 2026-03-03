import { Skill, SkillContext, SkillGroup, SkillResult } from "./types";
import { hasDispatchToken } from "./dispatchGuard";

export interface MCPClient {
  call(skillId: string, input: unknown): Promise<{ data: unknown; cost?: number }>;
}

export class MCPSkill implements Skill {
  constructor(
    public readonly id: string,
    public readonly description: string,
    public readonly group: SkillGroup,
    private readonly mcpClient: MCPClient,
    public readonly costWeight = 1
  ) {}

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
      const res = await this.mcpClient.call(this.id, input);
      return {
        success: true,
        output: res.data,
        cost: res.cost ?? 1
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
