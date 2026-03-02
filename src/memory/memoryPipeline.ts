import path from "node:path";
import fs from "node:fs/promises";
import { writeMemory, readMemory } from "./longTerm";
import { writeLongMemory } from "./memoryManager";
import { VectorStore } from "./vectorStore";
import { embed } from "./embeddingService";
import { getAppConfig } from "../config/appConfig";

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

async function readJsonArray<T>(filePath: string): Promise<T[]> {
  try {
    const raw = await fs.readFile(filePath, "utf8");
    const clean = raw.replace(/^\uFEFF/, "");
    const parsed = JSON.parse(clean);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

async function writeJsonArray<T>(filePath: string, items: T[]): Promise<void> {
  await fs.writeFile(filePath, JSON.stringify(items, null, 2), "utf8");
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
