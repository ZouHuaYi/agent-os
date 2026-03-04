export function simpleEmbedding(text: string): number[] {
  const vec = new Array<number>(8).fill(0);
  for (let i = 0; i < text.length; i += 1) {
    vec[i % vec.length] += text.charCodeAt(i);
  }
  const norm = Math.sqrt(vec.reduce((sum, v) => sum + v * v, 0)) || 1;
  return vec.map((v) => v / norm);
}
