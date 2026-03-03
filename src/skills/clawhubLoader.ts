import path from "node:path";
import fs from "node:fs";
import { logger } from "../utils/logger";
import { Skill, SkillGroup } from "./types";
import { ClawHubScriptSkill } from "./clawhubScriptSkill";

export interface ClawHubLoaderConfig {
  enabled: boolean;
  rootDir: string;
  allowedEnv: string[];
  scriptTimeoutMs: number;
  allowedScriptExtensions: string[];
}

interface SkillFrontmatter {
  name?: string;
  description?: string;
  group?: SkillGroup;
  entrypoint?: string;
  costWeight?: number;
}

function sanitizeId(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function parseFrontmatter(content: string): SkillFrontmatter {
  const trimmed = content.trimStart();
  if (!trimmed.startsWith("---")) {
    return {};
  }

  const end = trimmed.indexOf("\n---", 3);
  if (end === -1) {
    return {};
  }

  const block = trimmed.slice(3, end).trim();
  const lines = block.split(/\r?\n/);
  const out: SkillFrontmatter = {};

  for (const line of lines) {
    const match = /^([a-zA-Z0-9_]+)\s*:\s*(.+)$/.exec(line.trim());
    if (!match) {
      continue;
    }
    const key = match[1];
    const value = match[2].replace(/^['"]|['"]$/g, "").trim();
    if (key === "name") {
      out.name = value;
    }
    if (key === "description") {
      out.description = value;
    }
    if (key === "group" && (value === "core" || value === "data" || value === "external")) {
      out.group = value;
    }
    if (key === "entrypoint") {
      out.entrypoint = value;
    }
    if (key === "costWeight") {
      const n = Number(value);
      if (Number.isFinite(n) && n > 0) {
        out.costWeight = n;
      }
    }
  }

  return out;
}

function pickEntrypoint(
  skillDir: string,
  preferredEntrypoint: string | undefined,
  allowedExtensions: Set<string>
): string | undefined {
  if (preferredEntrypoint) {
    const p = path.resolve(skillDir, preferredEntrypoint);
    if (fs.existsSync(p)) {
      const ext = path.extname(p).toLowerCase();
      if (allowedExtensions.has(ext)) {
        return p;
      }
    }
  }

  const scriptsDir = path.resolve(skillDir, "scripts");
  if (!fs.existsSync(scriptsDir)) {
    return undefined;
  }

  const files = fs.readdirSync(scriptsDir)
    .filter((name) => allowedExtensions.has(path.extname(name).toLowerCase()))
    .sort((a, b) => a.localeCompare(b));

  if (files.length === 0) {
    return undefined;
  }

  const preferred = files.find((f) => /search|run|main|index/i.test(f));
  const selected = preferred ?? files[0];
  return path.resolve(scriptsDir, selected);
}

export function loadClawHubSkills(config: ClawHubLoaderConfig): Skill[] {
  if (!config.enabled) {
    return [];
  }

  const rootDir = path.resolve(process.cwd(), config.rootDir);
  if (!fs.existsSync(rootDir)) {
    return [];
  }

  const allowedExtensions = new Set(config.allowedScriptExtensions.map((x) => x.toLowerCase()));
  const children = fs.readdirSync(rootDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => path.resolve(rootDir, d.name));

  const skills: Skill[] = [];

  for (const dir of children) {
    const skillMdPath = path.resolve(dir, "SKILL.md");
    if (!fs.existsSync(skillMdPath)) {
      continue;
    }

    try {
      const raw = fs.readFileSync(skillMdPath, "utf8");
      const meta = parseFrontmatter(raw);
      const id = sanitizeId(meta.name ?? path.basename(dir));
      if (!id) {
        continue;
      }

      const entrypoint = pickEntrypoint(dir, meta.entrypoint, allowedExtensions);
      if (!entrypoint) {
        logger.warn("clawhub skill skipped (no script entrypoint)", { dir });
        continue;
      }

      const skill = new ClawHubScriptSkill({
        id,
        description: meta.description ?? `ClawHub skill from ${path.basename(dir)}`,
        group: meta.group ?? "external",
        skillDir: dir,
        scriptPath: entrypoint,
        allowedEnv: config.allowedEnv,
        timeoutMs: config.scriptTimeoutMs,
        costWeight: meta.costWeight ?? 1.4
      });

      skills.push(skill);
    } catch (error) {
      logger.warn("clawhub skill load failed", {
        dir,
        error: error instanceof Error ? error.message : String(error)
      });
    }
  }

  return skills;
}
