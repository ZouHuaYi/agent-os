import { Kernel } from "./kernel";
import { planTask } from "../planning/taskGraph";
import { detectDrift } from "../planning/driftDetector";
import { executeGraph } from "../execution/executor";
import { validateResult } from "../validation/resultValidator";
import { validateAlignment } from "../validation/alignmentValidator";
import { scoreTask } from "../scoring/taskScorer";
import { scoreTools } from "../scoring/toolScorer";
import { getMemoryWriteThreshold, updateStrategy } from "../scoring/strategyUpdater";
import { writeMemory } from "../memory/longTerm";
import { writeLongMemory } from "../memory/memoryManager";
import { compressMemoryIfNeeded } from "../memory/compressor";
import { logger } from "../utils/logger";

export async function runAgent(task: string): Promise<unknown> {
  const kernel = new Kernel();
  kernel.move("planning");

  const graph = await planTask(task);
  const drift = await detectDrift(task, graph);
  if (drift.drifted) {
    throw new Error(`drift detected: ${drift.reasons.join(",")}`);
  }

  kernel.move("executing");
  const execution = await executeGraph(graph);

  kernel.move("validating");
  const taskValidation = await validateResult(task, execution.finalOutput);
  const alignmentValidation = await validateAlignment(task, execution.finalOutput);
  const valid = taskValidation.ok && alignmentValidation.ok && !execution.interrupted;

  kernel.move("scoring");
  const score = await scoreTask(task, execution.finalOutput, valid);
  const rolledBack = !valid;
  await scoreTools(graph, score, execution.toolMetrics, rolledBack);
  await updateStrategy(graph.strategy ?? "simple", score);

  kernel.move("memory");
  const threshold = await getMemoryWriteThreshold(0.6);
  if (valid && score >= threshold) {
    const resultText = String(execution.finalOutput ?? "");
    await writeMemory(task, execution.finalOutput, score);
    await writeLongMemory(task, resultText, score);
    await compressMemoryIfNeeded();
  }

  kernel.move("done");
  logger.info("task finished", {
    valid,
    score,
    threshold,
    strategy: graph.strategy ?? "simple",
    driftSimilarity: drift.similarity
  });
  return execution.finalOutput;
}
