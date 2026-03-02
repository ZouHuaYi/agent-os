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

const MAX_CONTEXT_TOKENS = 320;
const MAX_TRIGGERS = 3;

function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

function formatCases(cases: RetrievedCase[], snippetMax = 220): string {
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

export function buildContextWithCircuitBreaker(task: string, cases: RetrievedCase[]): BuildResult {
  let triggerCount = 0;
  let snippetMax = 220;
  let workingCases = [...cases];
  let prompt = buildPrompt(task, workingCases, snippetMax);
  let tokens = estimateTokens(prompt);

  while (tokens > MAX_CONTEXT_TOKENS && triggerCount < MAX_TRIGGERS) {
    triggerCount += 1;

    if (snippetMax > 80) {
      snippetMax = Math.max(80, Math.floor(snippetMax * 0.7));
    } else if (workingCases.length > 1) {
      workingCases = workingCases.slice(0, workingCases.length - 1);
    }

    prompt = buildPrompt(task, workingCases, snippetMax);
    tokens = estimateTokens(prompt);
  }

  if (tokens > MAX_CONTEXT_TOKENS) {
    // Circuit open: hard degrade to core task only.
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
        estimatedTokens: estimateTokens(degradedPrompt)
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
