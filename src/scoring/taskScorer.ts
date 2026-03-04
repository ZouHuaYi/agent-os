export async function scoreTask(task: string, result: unknown, valid: boolean): Promise<number> {
  if (!valid) {
    return 0;
  }

  const text = String(result ?? "");
  let score = 0.4;
  if (text.toLowerCase().includes(task.toLowerCase().split(" ")[0] ?? "")) {
    score += 0.3;
  }
  if (text.length > 20) {
    score += 0.2;
  }
  if (text.length > 80) {
    score += 0.1;
  }
  return Math.min(1, score);
}
