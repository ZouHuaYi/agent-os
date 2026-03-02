import { scheduleToolRun } from "./scheduler";
import { ExecutionStateMachine } from "./stateMachine";
import { registry } from "../tools/registry";
import { TaskGraph, ExecutionResult } from "../types";
import { interruptController } from "./interrupt";
import { logger } from "../utils/logger";

export async function executeGraph(graph: TaskGraph): Promise<ExecutionResult> {
  const sm = new ExecutionStateMachine();
  const outputs: Record<string, unknown> = {};
  let interrupted = false;
  let lastOutput: unknown = null;

  for (const node of graph.nodes) {
    sm.setPending(node.id);
    if (await interruptController.shouldInterrupt(node.id)) {
      interrupted = true;
      logger.warn("execution interrupted by hook", { nodeId: node.id });
      break;
    }

    sm.start(node.id);
    const tool = registry.get(node.tool);
    try {
      const output = await scheduleToolRun(tool, node.input, node.timeout);
      outputs[node.id] = output;
      lastOutput = output;
      sm.succeed(node.id);
    } catch (error) {
      const timeout = error instanceof Error && error.message === "timeout";
      sm.fail(node.id, timeout);
      throw new Error(`node ${node.id} failed: ${String(error)}`);
    }
  }

  logger.info("execution states", sm.snapshot());
  return { outputs, finalOutput: lastOutput, interrupted };
}
