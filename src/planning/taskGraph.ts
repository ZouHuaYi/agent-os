import { estimateDifficulty } from "./difficulty";
import { matchCapability } from "./capability";
import { TaskGraph, TaskNode } from "../types";
import { retrieveRelevant } from "../memory/retriever";
import { chooseStrategy } from "../scoring/strategyUpdater";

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

function buildEnhancedPrompt(task: string, retrieved: Awaited<ReturnType<typeof retrieveRelevant>>): string {
  if (retrieved.length === 0) {
    return task;
  }

  const cases = retrieved
    .map((item, index) => {
      const text = String(item.metadata.result ?? "").slice(0, 220);
      return `Case${index + 1}(sim=${item.score.toFixed(3)}): ${text}`;
    })
    .join("\n");

  return `${task}\n\nRelevant historical cases:\n${cases}`;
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
  const llmInput = buildEnhancedPrompt(task, retrieved);

  const nodes: TaskNode[] = [];

  // Fixed strategy templates only; no dynamic graph mutation outside this whitelist.
  if (strategy === "search_then_llm" && capability.requiredTools.includes("search")) {
    nodes.push({ id: "search-1", tool: "search", input: task, timeout: 8000 });
  } else if (difficulty !== "low" && capability.requiredTools.includes("search")) {
    nodes.push({ id: "search-1", tool: "search", input: task, timeout: 8000 });
  }

  nodes.push({ id: "llm-1", tool: "llm", input: llmInput, timeout: 15000 });

  return deepFreeze({
    nodes,
    strategy
  });
}
