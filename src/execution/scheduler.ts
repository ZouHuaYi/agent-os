import { BaseTool } from "../tools/baseTool";
import { getToolWeight } from "../scoring/toolScorer";
import { isToolAvailable } from "./circuitBreaker";

function withTimeout<T>(promise: Promise<T>, timeout: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), timeout);
    promise
      .then((value) => {
        clearTimeout(timer);
        resolve(value);
      })
      .catch((error) => {
        clearTimeout(timer);
        reject(error);
      });
  });
}

export async function scheduleToolRun(
  tool: BaseTool,
  input: unknown,
  timeout: number
): Promise<unknown> {
  return withTimeout(tool.run(input, { timeout }), timeout);
}

export async function chooseTool(candidates: string[]): Promise<string> {
  if (candidates.length === 0) {
    throw new Error("No tool candidates provided");
  }

  const weighted = await Promise.all(
    candidates.map(async (name) => ({
      name,
      available: await isToolAvailable(name),
      weight: await getToolWeight(name)
    }))
  );

  const availableCandidates = weighted.filter((item) => item.available);
  if (availableCandidates.length === 0) {
    throw new Error(`All candidate tools are open-circuit: ${candidates.join(",")}`);
  }

  availableCandidates.sort((a, b) => b.weight - a.weight);
  return availableCandidates[0].name;
}
