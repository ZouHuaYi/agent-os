import path from "node:path";
import { ToolRunMetric } from "../types";
import { loadVersionedData, saveVersionedData } from "../storage/versionedStore";

const FAILURE_PROFILE_PATH = path.resolve(process.cwd(), "storage/failureProfiles.json");
const FAILURE_PROFILE_BACKUP_PATH = path.resolve(process.cwd(), "storage/failureProfiles.last.json");
const MAX_FAILURE_PROFILES = 300;

export interface FailureProfile {
  id: string;
  createdAt: number;
  traceId: string;
  strategy: string;
  stage: string;
  taskPreview: string;
  errorType: string;
  message: string;
  stackTop?: string;
  failedNodeId?: string;
  toolMetrics: ToolRunMetric[];
}

const FAILURE_PROFILE_SPEC = {
  path: FAILURE_PROFILE_PATH,
  backupPath: FAILURE_PROFILE_BACKUP_PATH,
  schema: "agentos.failure_profiles",
  version: 1,
  defaultData: [] as FailureProfile[]
};

function detectFailedNodeId(message: string): string | undefined {
  const matched = message.match(/node\s+([^\s]+)\s+failed/i);
  return matched?.[1];
}

function buildErrorType(error: unknown): string {
  if (error instanceof Error && error.name) {
    return error.name;
  }
  return typeof error;
}

function buildStackTop(error: unknown): string | undefined {
  if (!(error instanceof Error) || !error.stack) {
    return undefined;
  }
  return error.stack.split("\n").slice(0, 3).join(" | ");
}

export async function recordFailureProfile(input: {
  traceId: string;
  strategy: string;
  stage: string;
  task: string;
  error: unknown;
  toolMetrics: ToolRunMetric[];
}): Promise<FailureProfile> {
  const message = input.error instanceof Error ? input.error.message : String(input.error);
  const profile: FailureProfile = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: Date.now(),
    traceId: input.traceId,
    strategy: input.strategy,
    stage: input.stage,
    taskPreview: input.task.slice(0, 160),
    errorType: buildErrorType(input.error),
    message,
    stackTop: buildStackTop(input.error),
    failedNodeId: detectFailedNodeId(message),
    toolMetrics: input.toolMetrics
  };

  const all = await loadVersionedData(FAILURE_PROFILE_SPEC);
  const next = [...all, profile].slice(-MAX_FAILURE_PROFILES);
  await saveVersionedData(FAILURE_PROFILE_SPEC, next);
  return profile;
}
