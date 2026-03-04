import { embed } from "../memory/embeddingService";
import { cosine } from "../memory/vectorStore";
import { TaskGraph } from "../types";
import { skillRegistry } from "../skills/bootstrap";
import { getAppConfig } from "../config/appConfig";

export interface DriftReport {
  drifted: boolean;
  reasons: string[];
  similarity?: number;
}

function inputToSemanticText(input: unknown): string {
  if (typeof input === "string") {
    return input;
  }
  if (typeof input === "number" || typeof input === "boolean") {
    return String(input);
  }
  if (input && typeof input === "object") {
    const value = input as Record<string, unknown>;
    if (typeof value.query === "string" && value.query.trim()) {
      return value.query;
    }
    try {
      return JSON.stringify(input);
    } catch {
      return String(input);
    }
  }
  return String(input ?? "");
}

export async function detectDrift(task: string, graph: TaskGraph): Promise<DriftReport> {
  const driftCfg = getAppConfig().drift;
  const reasons: string[] = [];
  if (!task.trim()) {
    reasons.push("empty_task");
  }
  if (graph.nodes.length === 0) {
    reasons.push("empty_graph");
  }
  for (const node of graph.nodes) {
    const toolName = node.tool.split("|")[0]?.trim() ?? node.tool;
    if (!skillRegistry.has(toolName)) {
      reasons.push(`unknown_tool:${node.tool}`);
    }
  }

  const current = graph.nodes.map((n) => inputToSemanticText(n.input)).join(" ").trim();
  if (task.trim() && current) {
    const [originalVec, currentVec] = await Promise.all([embed(task), embed(current)]);
    const similarity = cosine(originalVec, currentVec);
    if (similarity < driftCfg.semanticThreshold) {
      reasons.push(`semantic_drift:${similarity.toFixed(3)}`);
    }
    return {
      drifted: reasons.length > 0,
      reasons,
      similarity
    };
  }

  return {
    drifted: reasons.length > 0,
    reasons
  };
}
