import path from "node:path";
import fs from "node:fs";
import { spawn } from "node:child_process";
import { hasDispatchToken } from "./dispatchGuard";
import { Skill, SkillContext, SkillGroup, SkillResult } from "./types";

export interface ClawHubScriptSkillOptions {
  id: string;
  description: string;
  group: SkillGroup;
  skillDir: string;
  scriptPath: string;
  allowedEnv: string[];
  timeoutMs: number;
  costWeight?: number;
}

function resolveRunner(scriptPath: string): { command: string; args: string[] } {
  const ext = path.extname(scriptPath).toLowerCase();
  if (ext === ".js" || ext === ".mjs" || ext === ".cjs") {
    return { command: process.execPath, args: [scriptPath] };
  }
  if (ext === ".py") {
    return { command: "python", args: [scriptPath] };
  }
  if (ext === ".sh") {
    return { command: "sh", args: [scriptPath] };
  }
  throw new Error(`Unsupported script extension: ${ext}`);
}

function pickEnv(allowedKeys: string[]): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {
    PATH: process.env.PATH,
    SystemRoot: process.env.SystemRoot,
    ComSpec: process.env.ComSpec,
    HOME: process.env.HOME,
    USERPROFILE: process.env.USERPROFILE,
    TMP: process.env.TMP,
    TEMP: process.env.TEMP
  };

  for (const key of allowedKeys) {
    if (process.env[key] !== undefined) {
      env[key] = process.env[key];
    }
  }

  return env;
}

async function runScript(
  scriptPath: string,
  input: unknown,
  cwd: string,
  timeout: number,
  allowedEnv: string[]
): Promise<{ stdout: string; stderr: string; code: number | null }> {
  const runner = resolveRunner(scriptPath);

  return new Promise((resolve, reject) => {
    const child = spawn(runner.command, runner.args, {
      cwd,
      stdio: ["pipe", "pipe", "pipe"],
      env: pickEnv(allowedEnv)
    });

    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error("script_timeout"));
    }, timeout);

    child.stdout.on("data", (chunk) => {
      stdout += String(chunk);
    });

    child.stderr.on("data", (chunk) => {
      stderr += String(chunk);
    });

    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });

    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ stdout, stderr, code });
    });

    try {
      child.stdin.write(JSON.stringify(input ?? null));
      child.stdin.end();
    } catch {
      child.stdin.end();
    }
  });
}

function parseOutput(stdout: string): unknown {
  const text = stdout.trim();
  if (!text) {
    return null;
  }

  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

export class ClawHubScriptSkill implements Skill {
  readonly id: string;
  readonly description: string;
  readonly group: SkillGroup;
  readonly costWeight: number;

  private readonly skillDir: string;
  private readonly scriptPath: string;
  private readonly allowedEnv: string[];
  private readonly timeoutMs: number;

  constructor(options: ClawHubScriptSkillOptions) {
    this.id = options.id;
    this.description = options.description;
    this.group = options.group;
    this.costWeight = options.costWeight ?? 1;
    this.skillDir = options.skillDir;
    this.scriptPath = options.scriptPath;
    this.allowedEnv = options.allowedEnv;
    this.timeoutMs = options.timeoutMs;

    if (!fs.existsSync(this.scriptPath)) {
      throw new Error(`ClawHub script not found: ${this.scriptPath}`);
    }
  }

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
      const { stdout, stderr, code } = await runScript(
        this.scriptPath,
        input,
        this.skillDir,
        Math.min(this.timeoutMs, context.timeout),
        this.allowedEnv
      );

      if (code !== 0) {
        return {
          success: false,
          output: null,
          cost: 0,
          error: `script_exit_${code}: ${stderr.trim()}`
        };
      }

      return {
        success: true,
        output: parseOutput(stdout),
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
