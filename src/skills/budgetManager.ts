import { AppError } from "../errors/appError";

export interface SkillBudgetPolicy {
  taskBudget: number;
  maxSingleCallCost: number;
}

export class SkillBudgetManager {
  private readonly taskSpent = new Map<string, number>();

  constructor(private readonly policy: SkillBudgetPolicy) {}

  ensureAllowed(taskId: string, estimatedCost: number): void {
    if (estimatedCost > this.policy.maxSingleCallCost) {
      throw new AppError("BUDGET_EXCEEDED", `Skill call exceeds maxSingleCallCost: ${estimatedCost.toFixed(2)}`);
    }

    const spent = this.taskSpent.get(taskId) ?? 0;
    if (spent + estimatedCost > this.policy.taskBudget) {
      throw new AppError("BUDGET_EXCEEDED", `Skill budget exceeded for task ${taskId}`);
    }
  }

  consume(taskId: string, cost: number): void {
    const spent = this.taskSpent.get(taskId) ?? 0;
    this.taskSpent.set(taskId, spent + cost);
  }

  getSpent(taskId: string): number {
    return this.taskSpent.get(taskId) ?? 0;
  }

  clear(taskId: string): void {
    this.taskSpent.delete(taskId);
  }
}
