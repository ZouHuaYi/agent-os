import { estimateDifficulty } from "./difficulty";
import { matchCapability } from "./capability";
import { TaskGraph, TaskNode } from "../types";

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

  const nodes: TaskNode[] = [];
  if (difficulty !== "low" && capability.requiredTools.includes("search")) {
    nodes.push({ id: "search-1", tool: "search", input: task, timeout: 8000 });
  }
  nodes.push({ id: "llm-1", tool: "llm", input: task, timeout: 15000 });

  return deepFreeze({ nodes });
}
