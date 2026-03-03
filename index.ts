import { runAgent } from "./src/core/agent";

async function main() {
  const task = process.argv.slice(2).join(" ") || "Explain quantum computing";
  const result = await runAgent(task);
  console.log("Final:", result);
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  if (message.includes("drift detected")) {
    console.error("任务规划偏差较大，系统已保护性中止。");
    console.error("建议：把任务写得更具体，例如：计算数组 [1,2,3,4] 的和。");
    console.error("详细原因:", message);
  } else {
    console.error("Fatal:", error);
  }
  process.exitCode = 1;
});
