import path from "node:path";
import fs from "node:fs/promises";
import { SkillStats } from "./types";

const SKILLS_PATH = path.resolve(process.cwd(), "storage/skills.json");
const SKILLS_BACKUP_PATH = path.resolve(process.cwd(), "storage/skills.last.json");

const WINDOW_SIZE = 20;

type SkillStatsMap = Record<string, SkillStats>;

function normalize(stats?: Partial<SkillStats>): SkillStats {
  return {
    totalCalls: stats?.totalCalls ?? 0,
    successCalls: stats?.successCalls ?? 0,
    totalScore: stats?.totalScore ?? 0,
    totalCost: stats?.totalCost ?? 0,
    recentWindow: Array.isArray(stats?.recentWindow)
      ? stats!.recentWindow!.slice(-WINDOW_SIZE)
      : []
  };
}

export class SkillStatsManager {
  private loaded = false;
  private stats: Map<string, SkillStats> = new Map();

  private async ensureLoaded(): Promise<void> {
    if (this.loaded) {
      return;
    }
    try {
      const raw = await fs.readFile(SKILLS_PATH, "utf8");
      const parsed = JSON.parse(raw) as Record<string, Partial<SkillStats>>;
      for (const [skillId, stat] of Object.entries(parsed)) {
        this.stats.set(skillId, normalize(stat));
      }
    } catch {
      this.stats = new Map();
    }
    this.loaded = true;
  }

  private async save(): Promise<void> {
    await this.ensureLoaded();
    const out: SkillStatsMap = {};
    for (const [skillId, stat] of this.stats.entries()) {
      out[skillId] = stat;
    }

    try {
      const previous = await fs.readFile(SKILLS_PATH, "utf8");
      await fs.writeFile(SKILLS_BACKUP_PATH, previous, "utf8");
    } catch {
      // ignore first-write backup errors
    }

    await fs.writeFile(SKILLS_PATH, JSON.stringify(out, null, 2), "utf8");
  }

  private async ensureSkill(skillId: string): Promise<SkillStats> {
    await this.ensureLoaded();
    const stat = this.stats.get(skillId);
    if (stat) {
      return stat;
    }
    const next = normalize();
    this.stats.set(skillId, next);
    return next;
  }

  async record(skillId: string, success: boolean, score: number, cost: number, now = Date.now()): Promise<void> {
    const stat = await this.ensureSkill(skillId);

    stat.totalCalls += 1;
    if (success) {
      stat.successCalls += 1;
    }
    stat.totalScore += score;
    stat.totalCost += cost;

    stat.recentWindow.push(now);
    if (stat.recentWindow.length > WINDOW_SIZE) {
      stat.recentWindow.shift();
    }

    await this.save();
  }

  async addScore(skillId: string, score: number): Promise<void> {
    const stat = await this.ensureSkill(skillId);
    stat.totalScore += score;
    await this.save();
  }

  async get(skillId: string): Promise<SkillStats | undefined> {
    await this.ensureLoaded();
    const stat = this.stats.get(skillId);
    return stat ? { ...stat, recentWindow: [...stat.recentWindow] } : undefined;
  }

  async rollback(): Promise<boolean> {
    try {
      const backup = await fs.readFile(SKILLS_BACKUP_PATH, "utf8");
      await fs.writeFile(SKILLS_PATH, backup, "utf8");
      this.loaded = false;
      this.stats = new Map();
      return true;
    } catch {
      return false;
    }
  }
}
