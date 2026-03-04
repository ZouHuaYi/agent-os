import { Kernel } from "./kernel";
import { AgentStage } from "./lifecycle";
import { planTask } from "../planning/taskGraph";
import { detectDrift } from "../planning/driftDetector";
import { executeGraph, ExecutionGraphError } from "../execution/executor";
import { validateResult } from "../validation/resultValidator";
import { validateAlignment } from "../validation/alignmentValidator";
import { scoreTask } from "../scoring/taskScorer";
import { scoreTools, rollbackToolScore } from "../scoring/toolScorer";
import { getMemoryWriteThreshold, rollbackStrategyState, updateStrategy } from "../scoring/strategyUpdater";
import { compressMemoryIfNeeded } from "../memory/compressor";
import { createTraceId, logger, withLogContext } from "../utils/logger";
import { recordStrategyResult, recordToolResult } from "../execution/circuitBreaker";
import { commitGraphAsLastGood, rollbackToLastGoodGraph, snapshotCurrentGraph } from "../execution/graphRollback";
import { processMemoryCandidate } from "../memory/memoryPipeline";
import { initExecutionState, loadLastSafePoint, rollbackExecutionStateToSafePoint } from "../execution/stateCheckpoint";
import { runVectorMemoryDecayAndCluster } from "../memory/hygiene";
import { getAppConfig } from "../config/appConfig";
import { recordFailureProfile } from "../observability/failureProfiler";
import { incrementCounter } from "../observability/metrics";

export async function runAgent(task: string): Promise<unknown> {
  const traceId = createTraceId();

  return withLogContext({ traceId }, async () => {
    const kernel = new Kernel();
    let currentStage: AgentStage = "planning";
    const moveStage = (stage: AgentStage) => {
      currentStage = stage;
      kernel.move(stage);
    };

    moveStage("planning");
    logger.info("task started", { taskPreview: task.slice(0, 120) });

    const graph = await planTask(task);
    const strategy = graph.strategy ?? "simple";
    await snapshotCurrentGraph(task, graph);
    await initExecutionState(task, strategy, graph);

    const drift = await detectDrift(task, graph);
    if (drift.drifted) {
      const driftCfg = getAppConfig().drift;
      const onlySemanticDrift = drift.reasons.every((reason) => reason.startsWith("semantic_drift:"));
      const semanticScore = drift.similarity ?? 0;
      const tolerableSemanticDrift = onlySemanticDrift && semanticScore >= driftCfg.tolerableSemanticThreshold;

      if (tolerableSemanticDrift) {
        logger.warn("semantic drift tolerated; execution continues", {
          similarity: semanticScore,
          reasons: drift.reasons,
          taskPreview: task.slice(0, 120)
        });
      } else {
        await recordStrategyResult(strategy, false);
        await rollbackToLastGoodGraph();
        throw new Error(`drift detected: ${drift.reasons.join(",")}`);
      }
    }

    try {
      moveStage("executing");
      let execution;

      try {
        execution = await executeGraph(graph, { task, strategy });
      } catch (error) {
        if (!(error instanceof ExecutionGraphError)) {
          throw error;
        }

        const safePoint = await loadLastSafePoint(task, strategy);
        if (!safePoint || safePoint.nextNodeIndex >= graph.nodes.length) {
          throw error;
        }

        await rollbackExecutionStateToSafePoint();
        logger.warn("recovering execution from safe point", {
          strategy,
          nextNodeIndex: safePoint.nextNodeIndex,
          recoveredMetrics: safePoint.toolMetrics.length
        });

        execution = await executeGraph(graph, {
          task,
          strategy,
          startIndex: safePoint.nextNodeIndex,
          initialOutputs: safePoint.outputs,
          initialLastOutput: safePoint.lastOutput,
          initialMetrics: safePoint.toolMetrics
        });
      }

      moveStage("validating");
      const taskValidation = await validateResult(task, execution.finalOutput);
      const alignmentValidation = await validateAlignment(task, execution.finalOutput);
      const valid = taskValidation.ok && alignmentValidation.ok && !execution.interrupted;

      await Promise.all(
        execution.toolMetrics.map((metric) => recordToolResult(metric.tool, metric.success))
      );

      if (!valid) {
        await recordStrategyResult(strategy, false);
        await rollbackToLastGoodGraph();
        logger.warn("validation failed; graph rolled back", {
          strategy,
          taskValidation,
          alignmentValidation
        });
        return execution.finalOutput;
      }

      moveStage("scoring");
      const score = await scoreTask(task, execution.finalOutput, valid);
      await scoreTools(graph, score, execution.toolMetrics, false);
      await updateStrategy(strategy, score);
      await recordStrategyResult(strategy, true);

      moveStage("memory");
      const threshold = await getMemoryWriteThreshold(0.6);
      const resultText = String(execution.finalOutput ?? "");
      const memoryDecision = await processMemoryCandidate(task, resultText, score, threshold);

      if (memoryDecision.accepted) {
        await compressMemoryIfNeeded();
        await runVectorMemoryDecayAndCluster();
      } else {
        logger.warn("memory candidate rejected", {
          candidateId: memoryDecision.candidateId,
          reasons: memoryDecision.reasons
        });
      }

      await commitGraphAsLastGood(task, graph);

      moveStage("done");
      logger.info("task finished", {
        valid,
        score,
        threshold,
        strategy,
        driftSimilarity: drift.similarity,
        memoryAccepted: memoryDecision.accepted,
        contextCircuit: graph.contextCircuit
      });
      void incrementCounter("agent_run_total", { outcome: "success", strategy });
      return execution.finalOutput;
    } catch (error) {
      void incrementCounter("agent_run_total", { outcome: "error", stage: currentStage });
      const metrics = error instanceof ExecutionGraphError ? error.toolMetrics : [];
      await Promise.all(metrics.map((metric) => recordToolResult(metric.tool, false)));
      await recordStrategyResult(strategy, false);

      await Promise.all([
        rollbackToolScore(),
        rollbackStrategyState(),
        rollbackToLastGoodGraph(),
        rollbackExecutionStateToSafePoint()
      ]);

      const failureProfile = await recordFailureProfile({
        traceId,
        strategy,
        stage: currentStage,
        task,
        error,
        toolMetrics: metrics
      });

      const message = error instanceof Error ? error.message : String(error);
      logger.error("execution failed; rolled back state", {
        strategy,
        stage: currentStage,
        message,
        failureProfileId: failureProfile.id,
        failedNodeId: failureProfile.failedNodeId
      });
      throw new Error(message);
    }
  });
}
