import { embed } from "../memory/embeddingService";
import { cosine } from "../memory/vectorStore";
import { Skill, SkillExposurePolicy } from "./types";
import { SkillRegistry } from "./registry";

export interface SkillExposureInput {
  candidateSkillIds?: string[];
  stage: number;
  policy: SkillExposurePolicy;
  taskEmbedding?: number[];
  taskText?: string;
  consecutiveFailures?: number;
}

interface RankedSkill {
  skill: Skill;
  similarity: number;
}

export class SkillExposureController {
  private readonly descEmbeddingCache = new Map<string, number[]>();

  constructor(private readonly registry: SkillRegistry) {}

  async expose(input: SkillExposureInput): Promise<Skill[]> {
    const policy = input.policy;

    let skills = input.candidateSkillIds && input.candidateSkillIds.length > 0
      ? input.candidateSkillIds
        .map((id) => this.registry.get(id))
        .filter((s): s is Skill => Boolean(s))
      : this.registry.list();

    if (skills.length === 0) {
      return [];
    }

    if (policy.stageBased) {
      skills = skills.filter((skill) => this.matchStage(skill, input.stage));
    }

    if (policy.embeddingFilter) {
      const taskEmbedding = input.taskEmbedding ?? await this.safeEmbed(input.taskText ?? "");
      if (taskEmbedding) {
        skills = await this.semanticFilter(skills, taskEmbedding, policy.semanticTopK);
      }
    }

    let limited = skills.slice(0, Math.max(1, policy.maxVisible));

    const consecutiveFailures = input.consecutiveFailures ?? 0;
    if (policy.allowEscalation && consecutiveFailures > 0) {
      const expandedSize = Math.min(
        skills.length,
        Math.max(policy.maxVisible, policy.maxVisible + consecutiveFailures * Math.max(1, policy.escalationStep))
      );
      limited = skills.slice(0, expandedSize);
    }

    return limited;
  }

  private matchStage(skill: Skill, stage: number): boolean {
    if (stage <= 0) {
      return skill.group === "core";
    }
    if (stage === 1) {
      return skill.group === "core" || skill.group === "data";
    }
    return true;
  }

  private async semanticFilter(skills: Skill[], taskEmbedding: number[], topK: number): Promise<Skill[]> {
    const ranked: RankedSkill[] = [];
    for (const skill of skills) {
      const emb = await this.getSkillDescriptionEmbedding(skill);
      const similarity = cosine(taskEmbedding, emb);
      ranked.push({ skill, similarity });
    }

    ranked.sort((a, b) => b.similarity - a.similarity);
    const k = Math.max(1, Math.min(topK, ranked.length));
    return ranked.slice(0, k).map((item) => item.skill);
  }

  private async getSkillDescriptionEmbedding(skill: Skill): Promise<number[]> {
    const key = `${skill.id}:${skill.description}`;
    const cached = this.descEmbeddingCache.get(key);
    if (cached) {
      return cached;
    }
    const emb = await embed(skill.description);
    this.descEmbeddingCache.set(key, emb);
    return emb;
  }

  private async safeEmbed(text: string): Promise<number[] | undefined> {
    const normalized = text.trim();
    if (!normalized) {
      return undefined;
    }

    try {
      return await embed(normalized);
    } catch {
      return undefined;
    }
  }
}
