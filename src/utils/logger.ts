import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";

type Level = "info" | "warn" | "error";

type LogContext = Record<string, string | number | boolean>;

const contextStore = new AsyncLocalStorage<LogContext>();

function getContext(): LogContext {
  return contextStore.getStore() ?? {};
}

export function createTraceId(): string {
  return randomUUID();
}

export function withLogContext<T>(context: LogContext, fn: () => T): T {
  const parent = getContext();
  return contextStore.run({ ...parent, ...context }, fn);
}

function log(level: Level, message: string, data?: unknown) {
  const stamp = new Date().toISOString();
  const context = getContext();
  const traceId = typeof context.traceId === "string" ? context.traceId : undefined;
  const traceSegment = traceId ? ` [trace:${traceId}]` : "";

  if (data === undefined && Object.keys(context).length === 0) {
    console.log(`[${stamp}] [${level}]${traceSegment} ${message}`);
    return;
  }

  const payload: Record<string, unknown> = { ...context };
  if (data !== undefined) {
    payload.data = data;
  }
  console.log(`[${stamp}] [${level}]${traceSegment} ${message}`, payload);
}

export const logger = {
  info: (message: string, data?: unknown) => log("info", message, data),
  warn: (message: string, data?: unknown) => log("warn", message, data),
  error: (message: string, data?: unknown) => log("error", message, data)
};
