import { BaseTool } from "../tools/baseTool";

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
