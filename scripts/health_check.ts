import { getAppConfig } from "../src/config/appConfig";
import { runStartupChecks } from "../src/runtime/startupChecks";

async function main(): Promise<void> {
  const report = await runStartupChecks(getAppConfig());
  console.log(JSON.stringify(report, null, 2));
  if (!report.ok) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error("HEALTH_CHECK_FATAL", error);
  process.exitCode = 1;
});

