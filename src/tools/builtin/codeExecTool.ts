import { BaseTool, ToolRunOptions } from "../baseTool";
import os from "node:os";
import process from "node:process";

interface SystemEnvInput {
  mode?: string;
  query?: string;
}

function asSystemInput(input: unknown): SystemEnvInput {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return {};
  }
  return input as SystemEnvInput;
}

function collectSafeEnv(): Record<string, string> {
  const allowPrefix = ["NODE_", "npm_", "AGENT_OS_", "OPENAI_", "TAVILY_"];
  const sensitive = /(KEY|TOKEN|SECRET|PASSWORD|PWD|PASS)/i;
  const out: Record<string, string> = {};

  for (const [k, v] of Object.entries(process.env)) {
    if (!v) {
      continue;
    }
    if (sensitive.test(k)) {
      out[k] = "<redacted>";
      continue;
    }
    if (allowPrefix.some((p) => k.startsWith(p))) {
      out[k] = String(v);
    }
  }

  return out;
}

function formatBytes(value: number): string {
  const gb = value / (1024 ** 3);
  return `${gb.toFixed(2)} GiB`;
}

export class CodeExecTool extends BaseTool {
  readonly name = "codeExec";

  async run(input: unknown, _options: ToolRunOptions): Promise<unknown> {
    const parsed = asSystemInput(input);
    if (parsed.mode === "system_env") {
      const cpus = os.cpus() ?? [];
      return {
        query: parsed.query ?? "",
        system: {
          platform: process.platform,
          arch: process.arch,
          nodeVersion: process.version,
          pid: process.pid,
          cwd: process.cwd(),
          hostname: os.hostname(),
          osRelease: os.release(),
          uptimeSec: Math.floor(os.uptime()),
          cpuModel: cpus[0]?.model ?? "unknown",
          cpuCores: cpus.length,
          totalMemory: formatBytes(os.totalmem()),
          freeMemory: formatBytes(os.freemem()),
          loadAvg: os.loadavg()
        },
        env: collectSafeEnv()
      };
    }

    return {
      executed: true,
      input
    };
  }
}
