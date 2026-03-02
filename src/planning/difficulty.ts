export type Difficulty = "low" | "medium" | "high";

export function estimateDifficulty(task: string): Difficulty {
  const len = task.trim().length;
  if (len < 40) {
    return "low";
  }
  if (len < 120) {
    return "medium";
  }
  return "high";
}
