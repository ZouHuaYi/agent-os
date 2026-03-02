import { scheduleToolRun, chooseTool } from "./scheduler";
import { ExecutionStateMachine } from "./stateMachine";
import { registry } from "../tools/registry";
import { TaskGraph, ExecutionResult, ToolRunMetric } from "../types";
import { interruptController } from "./interrupt";
import { logger } from "../utils/logger";

export async function executeGraph(graph: TaskGraph): Promise<ExecutionResult> {
  const sm = new ExecutionStateMachine();
  const outputs: Record<string, unknown> = {};
  const metrics: ToolRunMetric[] = [];
  let interrupted = false;
  let lastOutput: unknown = null;

  for (const node of graph.nodes) {
    sm.setPending(node.id);
    if (await interruptController.shouldInterrupt(node.id)) {
      interrupted = true;
      logger.warn("execution interrupted by hook", { nodeId: node.id });
      break;
    }

    const candidates = node.tool
      .split("|")
      .map((x) => x.trim())
      .filter((x) => x.length > 0);

    const chosenName = await chooseTool(candidates);
    const tool = registry.get(chosenName);

    sm.start(node.id);
    const startedAt = Date.now();
    try {
      const output = await scheduleToolRun(tool, node.input, node.timeout);
      const latencyMs = Date.now() - startedAt;
      outputs[node.id] = output;
      lastOutput = output;
      sm.succeed(node.id);
      metrics.push({
        nodeId: node.id,
        requestedTool: node.tool,
        tool: chosenName,
        success: true,
        timedOut: false,
        latencyMs
      });
    } catch (error) {
      const timeout = error instanceof Error && error.message === "timeout";
      const latencyMs = Date.now() - startedAt;
      sm.fail(node.id, timeout);
      metrics.push({
        nodeId: node.id,
        requestedTool: node.tool,
        tool: chosenName,
        success: false,
        timedOut: timeout,
        latencyMs
      });
      throw new Error(`node ${node.id} failed: ${String(error)}`);
    }
  }

  logger.info("execution states", sm.snapshot());
  logger.info("tool metrics", metrics);
  return { outputs, finalOutput: lastOutput, interrupted, toolMetrics: metrics };
}
