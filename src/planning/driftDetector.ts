import { TaskGraph } from "../types";
import { registry } from "../tools/registry";

export interface DriftReport {
  drifted: boolean;
  reasons: string[];
}

export function detectDrift(task: string, graph: TaskGraph): DriftReport {
  const reasons: string[] = [];
  if (!task.trim()) {
    reasons.push("empty_task");
  }
  if (graph.nodes.length === 0) {
    reasons.push("empty_graph");
  }
  for (const node of graph.nodes) {
    if (!registry.has(node.tool)) {
      reasons.push(`unknown_tool:${node.tool}`);
    }
  }
  return { drifted: reasons.length > 0, reasons };
}
