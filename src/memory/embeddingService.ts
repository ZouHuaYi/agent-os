import crypto from "node:crypto";

export async function embed(text: string): Promise<number[]> {
  const hash = crypto.createHash("sha256").update(text).digest();
  return Array.from(hash.slice(0, 32)).map((v) => v / 255);
}
