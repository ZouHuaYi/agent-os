import { SkillSelectionPolicy } from "./types";
import { SkillRegistry } from "./registry";
import { SkillStatsManager } from "./statsManager";

function clampTau(tau: number): number {
  if (!Number.isFinite(tau) || tau <= 0) {
    return 0.5;
  }
  return tau;
}

export class SkillSelector {
  constructor(
    private readonly registry: SkillRegistry,
    private readonly stats: SkillStatsManager
  ) {}

  async select(availableSkillIds: string[], policy: SkillSelectionPolicy): Promise<string> {
    if (availableSkillIds.length === 0) {
      throw new Error("No available skills provided");
    }

    for (const id of availableSkillIds) {
      if (!this.registry.has(id)) {
        throw new Error(`Skill ${id} not registered`);
      }
    }

    const scored = await Promise.all(
      availableSkillIds.map(async (id) => {
        const stat = await this.stats.get(id);

        if (!stat || stat.totalCalls === 0) {
          return { id, value: 1 };
        }

        const avgScore = stat.totalScore / stat.totalCalls;
        const successRate = stat.successCalls / stat.totalCalls;
        const avgCost = stat.totalCost / stat.totalCalls;

        const fatigue = 1 / (1 + stat.recentWindow.length * policy.fatigueWeight);
        const value = (avgScore + successRate) - policy.costWeight * avgCost;

        return { id, value: value * fatigue };
      })
    );

    return this.softmaxSample(scored, clampTau(policy.tau));
  }

  private softmaxSample(scored: Array<{ id: string; value: number }>, tau: number): string {
    if (scored.length === 1) {
      return scored[0].id;
    }

    const maxValue = Math.max(...scored.map((s) => s.value));
    const expValues = scored.map((s) => Math.exp((s.value - maxValue) / tau));
    const sum = expValues.reduce((a, b) => a + b, 0);

    if (!Number.isFinite(sum) || sum <= 0) {
      return scored[0].id;
    }

    const probs = expValues.map((v) => v / sum);
    const r = Math.random();
    let cumulative = 0;

    for (let i = 0; i < probs.length; i += 1) {
      cumulative += probs[i];
      if (r <= cumulative) {
        return scored[i].id;
      }
    }

    return scored[0].id;
  }
}
