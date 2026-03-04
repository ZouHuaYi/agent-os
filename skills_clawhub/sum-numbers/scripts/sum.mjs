#!/usr/bin/env node
let raw = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  raw += chunk;
});
process.stdin.on("end", () => {
  let input = null;
  try {
    input = raw.trim() ? JSON.parse(raw) : null;
  } catch {
    process.stderr.write("Invalid JSON input");
    process.exit(2);
  }

  const source = Array.isArray(input)
    ? input
    : (input && Array.isArray(input.numbers) ? input.numbers : []);

  const numbers = source
    .map((x) => Number(x))
    .filter((n) => Number.isFinite(n));

  const sum = numbers.reduce((acc, n) => acc + n, 0);

  process.stdout.write(JSON.stringify({
    ok: true,
    skill: "sum-numbers",
    count: numbers.length,
    sum
  }));
});
