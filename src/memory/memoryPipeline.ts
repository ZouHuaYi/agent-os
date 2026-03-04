import path from "node:path";
import { writeMemory, readMemory } from "./longTerm";
import { writeLongMemory } from "./memoryManager";
import { VectorStore } from "./vectorStore";
import { embed } from "./embeddingService";
import { getAppConfig } from "../config/appConfig";
import { loadVersionedData, saveVersionedData } from "../storage/versionedStore";

const CANDIDATES_PATH = path.resolve(process.cwd(), "storage/memoryCandidates.json");
const REJECTED_PATH = path.resolve(process.cwd(), "storage/memoryRejected.json");

export interface MemoryCandidate {
  id: string;
  task: string;
  result: string;
  score: number;
  threshold: number;
  createdAt: number;
  status: "pending" | "approved" | "rejected";
  reasons: string[];
  reviewedAt?: number;
}

export interface MemoryDecision {
  accepted: boolean;
  candidateId: string;
  reasons: string[];
}

const CANDIDATES_SPEC = {
  path: CANDIDATES_PATH,
  schema: "agentos.memory_candidates",
  version: 1,
  defaultData: [] as MemoryCandidate[]
};

const REJECTED_SPEC = {
  path: REJECTED_PATH,
  schema: "agentos.memory_rejected",
  version: 1,
  defaultData: [] as MemoryCandidate[]
};

async function readJsonArray<T>(filePath: string): Promise<T[]> {
  if (filePath === CANDIDATES_PATH) {
    return loadVersionedData(CANDIDATES_SPEC) as Promise<T[]>;
  }
  if (filePath === REJECTED_PATH) {
    return loadVersionedData(REJECTED_SPEC) as Promise<T[]>;
  }
  return [];
}

async function writeJsonArray<T>(filePath: string, items: T[]): Promise<void> {
  if (filePath === CANDIDATES_PATH) {
    await saveVersionedData(CANDIDATES_SPEC, items as MemoryCandidate[]);
    return;
  }
  if (filePath === REJECTED_PATH) {
    await saveVersionedData(REJECTED_SPEC, items as MemoryCandidate[]);
  }
}

async function appendJsonItem<T>(filePath: string, item: T): Promise<void> {
  const list = await readJsonArray<T>(filePath);
  list.push(item);
  await writeJsonArray(filePath, list);
}

function buildCandidate(task: string, result: string, score: number, threshold: number): MemoryCandidate {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    task,
    result,
    score,
    threshold,
    createdAt: Date.now(),
    status: "pending",
    reasons: []
  };
}

async function reviewCandidate(candidate: MemoryCandidate): Promise<string[]> {
  const reasons: string[] = [];
  const cfg = getAppConfig().memory.pipeline;
  const task = candidate.task.trim();
  const result = candidate.result.trim();

  if (!task) {
    reasons.push("empty_task");
  }
  if (!result) {
    reasons.push("empty_result");
  }
  if (candidate.score < candidate.threshold) {
    reasons.push("below_threshold");
  }
  if (result.length < cfg.resultMinLength) {
    reasons.push("result_too_short");
  }
  if (result.length > cfg.resultMaxLength) {
    reasons.push("result_too_long");
  }

  const lower = result.toLowerCase();
  if (cfg.blockedTokens.some((token) => lower.includes(token))) {
    reasons.push("blocked_token");
  }
  if (cfg.recursivePatterns.some((token) => result.includes(token))) {
    reasons.push("recursive_summary_pattern");
  }
  if (task.length > 0 && result.includes(task) && result.length / Math.max(task.length, 1) > 40) {
    reasons.push("low_novelty_high_echo");
  }

  const memory = await readMemory();
  const exactDuplicate = memory.some((m) => m.task === candidate.task && String(m.result ?? "") === candidate.result);
  if (exactDuplicate) {
    reasons.push("duplicate_exact");
  }

  const store = new VectorStore();
  const vector = await embed(`${task}\n${result}`);
  const similar = await store.search(vector, 1);
  if (similar.length > 0 && similar[0].score > cfg.semanticDuplicateThreshold) {
    reasons.push("duplicate_semantic");
  }

  return reasons;
}

async function upsertCandidate(next: MemoryCandidate): Promise<void> {
  const list = await readJsonArray<MemoryCandidate>(CANDIDATES_PATH);
  const index = list.findIndex((item) => item.id === next.id);
  if (index >= 0) {
    list[index] = next;
  } else {
    list.push(next);
  }
  await writeJsonArray(CANDIDATES_PATH, list);
}

export async function processMemoryCandidate(
  task: string,
  result: string,
  score: number,
  threshold: number
): Promise<MemoryDecision> {
  const candidate = buildCandidate(task, result, score, threshold);
  await upsertCandidate(candidate);

  const reasons = await reviewCandidate(candidate);
  if (reasons.length > 0) {
    const rejected: MemoryCandidate = {
      ...candidate,
      status: "rejected",
      reasons,
      reviewedAt: Date.now()
    };
    await upsertCandidate(rejected);
    await appendJsonItem(REJECTED_PATH, rejected);

    return {
      accepted: false,
      candidateId: candidate.id,
      reasons
    };
  }

  await writeMemory(task, result, score);
  await writeLongMemory(task, result, score);

  const approved: MemoryCandidate = {
    ...candidate,
    status: "approved",
    reasons: [],
    reviewedAt: Date.now()
  };
  await upsertCandidate(approved);

  return {
    accepted: true,
    candidateId: candidate.id,
    reasons: []
  };
}
