import { isToolAvailable } from "../execution/circuitBreaker";
import { SkillRegistry } from "./registry";
import { SkillSelector } from "./selector";
import { SkillStatsManager } from "./statsManager";
import { SkillBudgetManager } from "./budgetManager";
import { SkillPermissionManager } from "./permissionManager";
import { SkillContext, SkillResult, SkillSelectionPolicy } from "./types";
import { createDispatchContext } from "./dispatchGuard";

export class SkillExecutionError extends Error {
  constructor(message: string, public readonly skillId?: string) {
    super(message);
    this.name = "SkillExecutionError";
  }
}

function withTimeout<T>(promise: Promise<T>, timeout: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), timeout);
    promise
      .then((value) => {
        clearTimeout(timer);
        resolve(value);
      })
      .catch((error) => {
        clearTimeout(timer);
        reject(error);
      });
  });
}

export class SkillManager {
  constructor(
    private readonly registry: SkillRegistry,
    private readonly stats: SkillStatsManager,
    private readonly selector: SkillSelector,
    private readonly permission: SkillPermissionManager,
    private readonly budget: SkillBudgetManager
  ) {}

  async executeSelected(
    availableSkillIds: string[],
    input: unknown,
    context: SkillContext,
    policy: SkillSelectionPolicy
  ): Promise<{ skillId: string; result: SkillResult }> {
    const allowed: string[] = [];

    for (const skillId of availableSkillIds) {
      const permitted = this.permission.canUse(skillId, {
        agentId: context.agentId,
        taskId: context.taskId
      });
      if (!permitted) {
        continue;
      }
      if (await isToolAvailable(skillId)) {
        allowed.push(skillId);
      }
    }

    if (allowed.length === 0) {
      throw new SkillExecutionError(`No allowed skills available: ${availableSkillIds.join(",")}`);
    }

    const skillId = await this.selector.select(allowed, policy);
    const result = await this.execute(skillId, input, context);
    return { skillId, result };
  }

  async execute(skillId: string, input: unknown, context: SkillContext): Promise<SkillResult> {
    const permitted = this.permission.canUse(skillId, {
      agentId: context.agentId,
      taskId: context.taskId
    });
    if (!permitted) {
      throw new SkillExecutionError(`Skill ${skillId} is not permitted for this agent`, skillId);
    }

    const skill = this.registry.get(skillId);
    if (!skill) {
      throw new SkillExecutionError(`Skill ${skillId} not found`, skillId);
    }

    const estimatedCost = Math.max(0.0001, skill.costWeight);
    this.budget.ensureAllowed(context.taskId, estimatedCost);

    let result: SkillResult;
    try {
      result = await withTimeout(skill.execute(input, createDispatchContext(context)), context.timeout);
    } catch (error) {
      await this.stats.record(skillId, false, context.successScore ?? 0, 0);
      throw new SkillExecutionError(
        `Skill ${skillId} failed: ${error instanceof Error ? error.message : String(error)}`,
        skillId
      );
    }

    const weightedCost = result.cost * skill.costWeight;
    this.budget.consume(context.taskId, weightedCost);
    await this.stats.record(skillId, result.success, context.successScore ?? 0, weightedCost);

    if (!result.success) {
      throw new SkillExecutionError(
        `Skill ${skillId} execution returned failure: ${result.error ?? "unknown"}`,
        skillId
      );
    }

    return {
      ...result,
      cost: weightedCost
    };
  }

  clearTaskBudget(taskId: string): void {
    this.budget.clear(taskId);
  }
}
