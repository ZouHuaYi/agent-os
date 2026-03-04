import { AppError } from "../errors/appError";

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function retry<T>(
  operation: () => Promise<T>,
  options?: {
    maxAttempts?: number;
    baseDelayMs?: number;
    maxDelayMs?: number;
    shouldRetry?: (error: unknown, attempt: number) => boolean;
  }
): Promise<T> {
  const maxAttempts = Math.max(1, options?.maxAttempts ?? 2);
  const baseDelayMs = Math.max(50, options?.baseDelayMs ?? 200);
  const maxDelayMs = Math.max(baseDelayMs, options?.maxDelayMs ?? 2000);

  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      const retriable = options?.shouldRetry
        ? options.shouldRetry(error, attempt)
        : (error instanceof AppError ? error.retriable : false);

      if (!retriable || attempt === maxAttempts) {
        throw error;
      }

      const jitter = Math.floor(Math.random() * 100);
      const delay = Math.min(maxDelayMs, baseDelayMs * (2 ** (attempt - 1)) + jitter);
      await sleep(delay);
    }
  }

  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

