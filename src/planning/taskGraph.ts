import { estimateDifficulty } from "./difficulty";
import { matchCapability } from "./capability";
import { TaskGraph, TaskNode } from "../types";
import { retrieveRelevant } from "../memory/retriever";
import { chooseStrategy } from "../scoring/strategyUpdater";
import { buildContextWithCircuitBreaker } from "./contextCircuit";
import { getAppConfig } from "../config/appConfig";

function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object") {
    Object.freeze(value);
    for (const key of Object.keys(value as object)) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      deepFreeze((value as any)[key]);
    }
  }
  return value;
}

export async function planTask(task: string): Promise<TaskGraph> {
  const difficulty = estimateDifficulty(task);
  const capability = matchCapability(task);
  if (capability.missingTools.length > 0) {
    throw new Error(`Missing tools: ${capability.missingTools.join(", ")}`);
  }

  const strategy = await chooseStrategy({
    task,
    difficulty,
    requiredTools: capability.requiredTools
  });

  const retrieved = await retrieveRelevant(task, 3);
  const contextResult = await buildContextWithCircuitBreaker(task, retrieved);
  const cfg = getAppConfig();

  const searchTimeout = Math.max(1000, cfg.models.embedding.timeoutMs);
  const llmTimeout = Math.max(2000, cfg.models.llm.timeoutMs);

  const nodes: TaskNode[] = [];
  const isSystemEnvQuery = /系统|环境|参数|环境变量|os|cpu|内存|platform|hostname/i.test(task);

  // For environment/system diagnostics, prefer direct execution tool and skip placeholder search/llm synthesis.
  if (isSystemEnvQuery && capability.requiredTools.includes("codeExec")) {
    nodes.push({
      id: "codeexec-1",
      tool: "codeExec",
      input: { mode: "system_env", query: task },
      timeout: Math.max(2000, llmTimeout)
    });
    return deepFreeze({
      nodes,
      strategy: "simple",
      contextCircuit: contextResult.info
    });
  }

  // Fixed strategy templates only; no dynamic graph mutation outside this whitelist.
  if (strategy === "search_then_llm" && capability.requiredTools.includes("search")) {
    nodes.push({ id: "search-1", tool: "search", input: task, timeout: searchTimeout });
  } else if (difficulty !== "low" && capability.requiredTools.includes("search")) {
    nodes.push({ id: "search-1", tool: "search", input: task, timeout: searchTimeout });
  }

  nodes.push({ id: "llm-1", tool: "llm", input: contextResult.prompt, timeout: llmTimeout });

  return deepFreeze({
    nodes,
    strategy,
    contextCircuit: contextResult.info
  });
}
