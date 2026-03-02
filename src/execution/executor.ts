import { scheduleToolRun, chooseTool } from "./scheduler";
import { ExecutionStateMachine } from "./stateMachine";
import { registry } from "../tools/registry";
import { TaskGraph, ExecutionResult, ToolRunMetric } from "../types";
import { interruptController } from "./interrupt";
import { logger } from "../utils/logger";
import { saveExecutionSafePoint } from "./stateCheckpoint";

export interface ExecuteGraphOptions {
  task: string;
  strategy: string;
  startIndex?: number;
  initialOutputs?: Record<string, unknown>;
  initialLastOutput?: unknown;
  initialMetrics?: ToolRunMetric[];
}

export class ExecutionGraphError extends Error {
  readonly toolMetrics: ToolRunMetric[];
  readonly outputs: Record<string, unknown>;
  readonly lastOutput: unknown;

  constructor(message: string, toolMetrics: ToolRunMetric[], outputs: Record<string, unknown>, lastOutput: unknown) {
    super(message);
    this.name = "ExecutionGraphError";
    this.toolMetrics = toolMetrics;
    this.outputs = outputs;
    this.lastOutput = lastOutput;
  }
}

export async function executeGraph(graph: TaskGraph, options: ExecuteGraphOptions): Promise<ExecutionResult> {
  const sm = new ExecutionStateMachine();
  const outputs: Record<string, unknown> = { ...(options.initialOutputs ?? {}) };
  const metrics: ToolRunMetric[] = [...(options.initialMetrics ?? [])];
  const startIndex = options.startIndex ?? 0;
  let interrupted = false;
  let lastOutput: unknown = options.initialLastOutput ?? null;

  for (let index = startIndex; index < graph.nodes.length; index += 1) {
    const node = graph.nodes[index];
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

    let chosenName: string;
    try {
      chosenName = await chooseTool(candidates);
    } catch (error) {
      const metric: ToolRunMetric = {
        nodeId: node.id,
        requestedTool: node.tool,
        tool: candidates[0] ?? node.tool,
        success: false,
        timedOut: false,
        latencyMs: 0
      };
      metrics.push(metric);
      throw new ExecutionGraphError(`node ${node.id} failed during selection: ${String(error)}`, metrics, outputs, lastOutput);
    }

    const tool = registry.get(chosenName);
    sm.start(node.id);
    const startedAt = Date.now();

    try {
      const output = await scheduleToolRun(tool, node.input, node.timeout);
      const latencyMs = Date.now() - startedAt;
      outputs[node.id] = output;
      lastOutput = output;
      sm.succeed(node.id);

      const metric: ToolRunMetric = {
        nodeId: node.id,
        requestedTool: node.tool,
        tool: chosenName,
        success: true,
        timedOut: false,
        latencyMs
      };
      metrics.push(metric);

      await saveExecutionSafePoint({
        task: options.task,
        strategy: options.strategy,
        nextNodeIndex: index + 1,
        outputs,
        lastOutput,
        toolMetrics: metrics,
        graph,
        createdAt: Date.now()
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
      throw new ExecutionGraphError(`node ${node.id} failed: ${String(error)}`, metrics, outputs, lastOutput);
    }
  }

  logger.info("execution states", sm.snapshot());
  logger.info("tool metrics", metrics);
  return { outputs, finalOutput: lastOutput, interrupted, toolMetrics: metrics };
}
