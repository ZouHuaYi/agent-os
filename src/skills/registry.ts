import { Skill } from "./types";

export class SkillRegistry {
  private readonly skills = new Map<string, Skill>();
  private locked = false;

  register(skill: Skill): void {
    if (this.locked) {
      throw new Error("Skill registry is locked");
    }
    if (this.skills.has(skill.id)) {
      throw new Error(`Skill ${skill.id} already exists`);
    }
    this.skills.set(skill.id, skill);
  }

  lock(): void {
    this.locked = true;
  }

  get(skillId: string): Skill | undefined {
    return this.skills.get(skillId);
  }

  require(skillId: string): Skill {
    const skill = this.skills.get(skillId);
    if (!skill) {
      throw new Error(`Skill ${skillId} not found`);
    }
    return skill;
  }

  has(skillId: string): boolean {
    return this.skills.has(skillId);
  }

  list(): Skill[] {
    return Array.from(this.skills.values());
  }

  listIds(): string[] {
    return Array.from(this.skills.keys());
  }
}
