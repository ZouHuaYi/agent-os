import { ExecutionStateMachine } from "./stateMachine";
import { TaskGraph, ExecutionResult, ToolRunMetric } from "../types";
import { interruptController } from "./interrupt";
import { logger } from "../utils/logger";
import { saveExecutionSafePoint } from "./stateCheckpoint";
import {
  getSkillExposurePolicy,
  getSkillSelectionPolicy,
  skillExposureController,
  skillManager
} from "../skills/bootstrap";
import { SkillExecutionError } from "../skills/manager";
import { SkillExposurePolicy, SkillSelectionPolicy } from "../skills/types";
import { embed } from "../memory/embeddingService";
import { incrementCounter, recordLatency } from "../observability/metrics";

export interface ExecuteGraphOptions {
  task: string;
  strategy: string;
  agentId?: string;
  selectionPolicy?: SkillSelectionPolicy;
  exposurePolicy?: SkillExposurePolicy;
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

function deriveStage(index: number, nodeCount: number): number {
  if (nodeCount <= 1) {
    return 1;
  }

  // Planning stage is outside executeGraph, so execution starts from stage 1.
  if (index === 0) {
    return 1;
  }

  const ratio = index / Math.max(nodeCount - 1, 1);
  if (ratio < 0.7) {
    return 1;
  }
  return 2;
}

async function buildTaskEmbedding(task: string): Promise<number[] | undefined> {
  const normalized = task.trim();
  if (!normalized) {
    return undefined;
  }

  try {
    return await embed(normalized);
  } catch {
    return undefined;
  }
}

export async function executeGraph(graph: TaskGraph, options: ExecuteGraphOptions): Promise<ExecutionResult> {
  const sm = new ExecutionStateMachine();
  const outputs: Record<string, unknown> = { ...(options.initialOutputs ?? {}) };
  const metrics: ToolRunMetric[] = [...(options.initialMetrics ?? [])];
  const startIndex = options.startIndex ?? 0;
  const selectionPolicy = options.selectionPolicy ?? getSkillSelectionPolicy();
  const exposurePolicy = options.exposurePolicy ?? getSkillExposurePolicy();
  const agentId = options.agentId ?? "agent-main";
  const taskEmbedding = await buildTaskEmbedding(options.task);

  let interrupted = false;
  let lastOutput: unknown = options.initialLastOutput ?? null;
  let consecutiveFailures = 0;

  try {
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

      const stage = deriveStage(index, graph.nodes.length);
      const exposed = await skillExposureController.expose({
        candidateSkillIds: candidates,
        stage,
        policy: exposurePolicy,
        taskEmbedding,
        taskText: options.task,
        consecutiveFailures
      });
      const visibleCandidates = exposed.map((skill) => skill.id);
      const executableCandidates = visibleCandidates.length > 0 ? visibleCandidates : candidates;

      sm.start(node.id);
      const startedAt = Date.now();

      try {
        const { skillId, result } = await skillManager.executeSelected(
          executableCandidates,
          node.input,
          {
            taskId: options.task,
            agentId,
            timeout: node.timeout
          },
          selectionPolicy
        );

        const latencyMs = Date.now() - startedAt;
        outputs[node.id] = result.output;
        lastOutput = result.output;
        sm.succeed(node.id);
        consecutiveFailures = 0;

        const metric: ToolRunMetric = {
          nodeId: node.id,
          requestedTool: node.tool,
          tool: skillId,
          success: true,
          timedOut: false,
          latencyMs,
          cost: result.cost
        };
        metrics.push(metric);
        void incrementCounter("tool_run_total", { tool: skillId, outcome: "success" });
        void recordLatency("tool_run_latency_ms", latencyMs, { tool: skillId });

        logger.info("skill exposure", {
          nodeId: node.id,
          stage,
          requested: candidates,
          visible: executableCandidates,
          selected: skillId,
          visibleCount: executableCandidates.length
        });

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
        consecutiveFailures += 1;
        const timeout = error instanceof Error && error.message.includes("timeout");
        const latencyMs = Date.now() - startedAt;
        const skillId = error instanceof SkillExecutionError && error.skillId
          ? error.skillId
          : (executableCandidates[0] ?? candidates[0] ?? node.tool);

        sm.fail(node.id, timeout);
        metrics.push({
          nodeId: node.id,
          requestedTool: node.tool,
          tool: skillId,
          success: false,
          timedOut: timeout,
          latencyMs,
          cost: 0
        });
        void incrementCounter("tool_run_total", { tool: skillId, outcome: "error", timeout });
        void recordLatency("tool_run_latency_ms", latencyMs, { tool: skillId, outcome: "error" });

        throw new ExecutionGraphError(`node ${node.id} failed: ${String(error)}`, metrics, outputs, lastOutput);
      }
    }

    logger.info("execution states", sm.snapshot());
    logger.info("tool metrics", metrics);
    return { outputs, finalOutput: lastOutput, interrupted, toolMetrics: metrics };
  } finally {
    skillManager.clearTaskBudget(options.task);
  }
}
