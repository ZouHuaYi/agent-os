import { runAgent } from "./src/core/agent";
import { getAppConfig } from "./src/config/appConfig";
import { runStartupChecks } from "./src/runtime/startupChecks";
import { AppError } from "./src/errors/appError";
import { logger } from "./src/utils/logger";

async function main() {
  const config = getAppConfig();
  if (process.env.AGENT_OS_SKIP_STARTUP_CHECKS !== "1") {
    const report = await runStartupChecks(config);
    for (const warning of report.warnings) {
      logger.warn("startup warning", { warning });
    }
    for (const check of report.checks) {
      if (check.ok) {
        logger.info("startup check", check);
      } else {
        logger.error("startup check", check);
      }
    }
    if (!report.ok) {
      throw new AppError("CONFIG_INVALID", "startup checks failed", { details: { checks: report.checks } });
    }
  }

  const task = process.argv.slice(2).join(" ") || "Explain quantum computing";
  const result = await runAgent(task);
  console.log("Final:", result);
}

main().catch((error) => {
  const appError = error instanceof AppError ? error : null;
  const message = error instanceof Error ? error.message : String(error);
  if (message.includes("drift detected")) {
    console.error("任务规划偏差较大，系统已保护性中止。");
    console.error("建议：把任务写得更具体，例如：计算数组 [1,2,3,4] 的和。");
    console.error("详细原因:", message);
  } else if (appError) {
    console.error(`Fatal(${appError.code}):`, appError.message);
    if (appError.details) {
      console.error("Details:", appError.details);
    }
  } else {
    console.error("Fatal:", error);
  }
  process.exitCode = 1;
});
