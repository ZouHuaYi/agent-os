import { getAppConfig } from "../config/appConfig";
import { getTokenizerClient } from "../models/modelFactory";

export interface RetrievedCase {
  score: number;
  metadata: {
    result: string;
  };
}

export interface ContextCircuitInfo {
  triggerCount: number;
  degraded: boolean;
  estimatedTokens: number;
}

interface BuildResult {
  prompt: string;
  info: ContextCircuitInfo;
}

async function estimateTokens(text: string): Promise<number> {
  try {
    return await getTokenizerClient().countTokens(text);
  } catch {
    return Math.ceil(text.length / 4);
  }
}

function formatCases(cases: RetrievedCase[], snippetMax: number): string {
  return cases
    .map((item, index) => {
      const text = String(item.metadata.result ?? "").slice(0, snippetMax);
      return `Case${index + 1}(sim=${item.score.toFixed(3)}): ${text}`;
    })
    .join("\n");
}

function buildPrompt(task: string, cases: RetrievedCase[], snippetMax: number): string {
  if (cases.length === 0) {
    return task;
  }

  const summaries = formatCases(cases, snippetMax);
  return [
    "Layer1: Core task",
    task,
    "",
    "Layer2: Current node objective",
    "Use relevant evidence to answer the task directly.",
    "",
    "Layer3: Historical summary",
    summaries
  ].join("\n");
}

export async function buildContextWithCircuitBreaker(task: string, cases: RetrievedCase[]): Promise<BuildResult> {
  const cfg = getAppConfig().contextCircuit;

  let triggerCount = 0;
  let snippetMax = cfg.initialSnippetMax;
  let workingCases = [...cases];
  let prompt = buildPrompt(task, workingCases, snippetMax);
  let tokens = await estimateTokens(prompt);

  while (tokens > cfg.maxContextTokens && triggerCount < cfg.maxTriggers) {
    triggerCount += 1;

    if (snippetMax > cfg.minSnippetMax) {
      snippetMax = Math.max(cfg.minSnippetMax, Math.floor(snippetMax * 0.7));
    } else if (workingCases.length > 1) {
      workingCases = workingCases.slice(0, workingCases.length - 1);
    }

    prompt = buildPrompt(task, workingCases, snippetMax);
    tokens = await estimateTokens(prompt);
  }

  if (tokens > cfg.maxContextTokens) {
    const degradedPrompt = [
      "Layer1: Core task",
      task,
      "",
      "Layer2: Current node objective",
      "Answer directly and briefly."
    ].join("\n");

    return {
      prompt: degradedPrompt,
      info: {
        triggerCount: triggerCount + 1,
        degraded: true,
        estimatedTokens: await estimateTokens(degradedPrompt)
      }
    };
  }

  return {
    prompt,
    info: {
      triggerCount,
      degraded: triggerCount > 0,
      estimatedTokens: tokens
    }
  };
}
