import { runAgent } from "./src/core/agent";

async function main() {
  const task = process.argv.slice(2).join(" ") || "Explain quantum computing";
  const result = await runAgent(task);
  console.log("Final:", result);
}

main().catch((error) => {
  console.error("Fatal:", error);
  process.exitCode = 1;
});
