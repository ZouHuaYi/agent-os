import fs from "node:fs/promises";
import path from "node:path";
import { AppError } from "../errors/appError";
import { AppConfig } from "../config/appConfig";
import { validateConfig } from "../config/validateConfig";

export interface StartupReport {
  ok: boolean;
  checks: Array<{ name: string; ok: boolean; message: string }>;
  warnings: string[];
}

async function canWriteStorage(config: AppConfig): Promise<void> {
  const targetPath = config.storage.provider === "sqlite"
    ? config.storage.sqlitePath
    : "storage/.file-adapter.check";
  const storageDir = path.dirname(path.resolve(process.cwd(), targetPath));
  await fs.mkdir(storageDir, { recursive: true });
  const tmp = path.resolve(storageDir, `.health-${Date.now()}.tmp`);
  await fs.writeFile(tmp, "ok", "utf8");
  await fs.unlink(tmp);
}

async function checkEndpointReachable(baseUrl: string, timeoutMs = 5000): Promise<void> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    await fetch(baseUrl.replace(/\/+$/, ""), {
      method: "GET",
      signal: controller.signal
    });
  } catch (error) {
    throw new AppError("MODEL_UNREACHABLE", `Cannot reach model endpoint: ${baseUrl}`, {
      retriable: false,
      cause: error
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function runStartupChecks(config: AppConfig): Promise<StartupReport> {
  const checks: StartupReport["checks"] = [];
  const warnings: string[] = [];

  const cfg = validateConfig(config);
  warnings.push(...cfg.warnings);
  checks.push({
    name: "config",
    ok: cfg.ok,
    message: cfg.ok ? "config validated" : cfg.errors.join("; ")
  });

  try {
    await canWriteStorage(config);
    checks.push({ name: "storage", ok: true, message: "storage writable" });
  } catch (error) {
    checks.push({
      name: "storage",
      ok: false,
      message: error instanceof Error ? error.message : String(error)
    });
  }

  if (config.models.llm.provider === "openai_compatible" && config.models.llm.baseUrl) {
    try {
      await checkEndpointReachable(config.models.llm.baseUrl, Math.min(5000, config.models.llm.timeoutMs));
      checks.push({ name: "llm_endpoint", ok: true, message: "reachable" });
    } catch (error) {
      checks.push({
        name: "llm_endpoint",
        ok: false,
        message: error instanceof Error ? error.message : String(error)
      });
    }
  }

  if (config.models.embedding.provider === "openai_compatible" && config.models.embedding.baseUrl) {
    try {
      await checkEndpointReachable(config.models.embedding.baseUrl, Math.min(5000, config.models.embedding.timeoutMs));
      checks.push({ name: "embedding_endpoint", ok: true, message: "reachable" });
    } catch (error) {
      checks.push({
        name: "embedding_endpoint",
        ok: false,
        message: error instanceof Error ? error.message : String(error)
      });
    }
  }

  return {
    ok: checks.every((c) => c.ok),
    checks,
    warnings
  };
}
