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
    input = { raw };
  }

  const out = {
    ok: true,
    skill: "echo-json",
    timestamp: new Date().toISOString(),
    input
  };

  process.stdout.write(JSON.stringify(out));
});
