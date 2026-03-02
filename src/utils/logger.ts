type Level = "info" | "warn" | "error";

function log(level: Level, message: string, data?: unknown) {
  const stamp = new Date().toISOString();
  if (data === undefined) {
    console.log(`[${stamp}] [${level}] ${message}`);
    return;
  }
  console.log(`[${stamp}] [${level}] ${message}`, data);
}

export const logger = {
  info: (message: string, data?: unknown) => log("info", message, data),
  warn: (message: string, data?: unknown) => log("warn", message, data),
  error: (message: string, data?: unknown) => log("error", message, data)
};
