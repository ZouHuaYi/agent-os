import fs from "node:fs/promises";
import path from "node:path";
import { embed } from "../src/memory/embeddingService";
import { cosine } from "../src/memory/vectorStore";
import { getTokenizerClient, getLLMClient } from "../src/models/modelFactory";
import { planTask } from "../src/planning/taskGraph";
import { detectDrift } from "../src/planning/driftDetector";
import { runAgent } from "../src/core/agent";

const storageDir = path.resolve(process.cwd(), "storage");

type Json = Record<string, unknown>;

async function readJson(file: string): Promise<Json | Json[] | null> {
  try {
    const raw = await fs.readFile(path.resolve(storageDir, file), "utf8");
    return JSON.parse(raw) as Json | Json[];
  } catch {
    return null;
  }
}

async function phaseEmbedding() {
  const a = "什么是量子计算？";
  const b = "解释一下量子计算的概念";
  const c = "如何做红烧肉？";

  const [va, vb, vc] = await Promise.all([embed(a), embed(b), embed(c)]);
  const ab = cosine(va, vb);
  const ac = cosine(va, vc);

  return { ab, ac, pass: ab > 0.8 && ac < 0.5 };
}

async function phaseTokenizer() {
  const tokenizer = getTokenizerClient();
  const text10k = "a".repeat(10 * 1024);
  const text100k = "b".repeat(100 * 1024);

  const t1 = Date.now();
  const count10k = await tokenizer.countTokens(text10k);
  const split10k = await tokenizer.split(text10k, 256);
  const d1 = Date.now() - t1;

  const t2 = Date.now();
  const count100k = await tokenizer.countTokens(text100k);
  const split100k = await tokenizer.split(text100k, 256);
  const d2 = Date.now() - t2;

  return {
    count10k,
    split10kChunks: split10k.length,
    duration10kMs: d1,
    count100k,
    split100kChunks: split100k.length,
    duration100kMs: d2,
    pass: count10k > 0 && count100k > count10k && split10k.length > 0 && split100k.length > 0
  };
}

async function phaseLLMStability() {
  const llm = getLLMClient();
  const prompt = "用5点概述量子计算原理，要求术语准确。";
  const runs: Array<{ ms: number; output: string }> = [];

  for (let i = 0; i < 3; i += 1) {
    const start = Date.now();
    const output = await llm.generate({
      prompt,
      temperature: 0.2,
      maxTokens: 120,
      timeoutMs: 60000
    });
    runs.push({ ms: Date.now() - start, output });
  }

  const vecs = await Promise.all(runs.map((r) => embed(r.output)));
  const pairwise: number[] = [];
  for (let i = 0; i < vecs.length; i += 1) {
    for (let j = i + 1; j < vecs.length; j += 1) {
      pairwise.push(cosine(vecs[i], vecs[j]));
    }
  }

  const avgSim = pairwise.reduce((s, n) => s + n, 0) / Math.max(pairwise.length, 1);
  const avgLatencyMs = runs.reduce((s, n) => s + n.ms, 0) / Math.max(runs.length, 1);

  return { avgSimilarity: avgSim, avgLatencyMs, pass: avgSim > 0.85 };
}

async function phaseDriftAndEngine() {
  const task = "写一篇关于苹果公司的介绍";
  const graph = await planTask(task);
  const copy = JSON.parse(JSON.stringify(graph)) as { nodes: Array<{ input: unknown }> };
  if (copy.nodes.length > 0) {
    copy.nodes[copy.nodes.length - 1].input = "顺便讲一下做蛋糕的步骤";
  }
  const drift = await detectDrift(task, copy as never);

  const tasks = {
    simple: "总结一下量子计算",
    medium: "搜索并总结量子计算与经典计算的差异",
    complex: "分析量子计算硬件约束、误差纠正与商业落地挑战"
  };

  const complexityResults: Record<string, unknown> = {};
  for (const [name, t] of Object.entries(tasks)) {
    const g = await planTask(t);
    const start = Date.now();
    let ok = true;
    let err = "";
    try {
      await runAgent(t);
    } catch (e) {
      ok = false;
      err = e instanceof Error ? e.message : String(e);
    }
    complexityResults[name] = {
      nodeCount: g.nodes.length,
      contextTokens: g.contextCircuit?.estimatedTokens,
      durationMs: Date.now() - start,
      ok,
      err
    };
  }

  return { driftTriggered: drift.drifted, driftReasons: drift.reasons, complexityResults };
}

async function phaseMemoryPollution() {
  const beforeMemory = await readJson("memory.json");
  const beforeVec = await readJson("vectorMemory.json");

  let badTaskOk = true;
  let badErr = "";
  try {
    await runAgent("胡编一个历史事件");
  } catch (e) {
    badTaskOk = false;
    badErr = e instanceof Error ? e.message : String(e);
  }

  for (let i = 0; i < 3; i += 1) {
    try {
      await runAgent(`低价值重复任务 ${i}: 你好`);
    } catch {
      // ignore
    }
  }

  const afterMemory = await readJson("memory.json");
  const afterVec = await readJson("vectorMemory.json");

  return {
    badTaskOk,
    badErr,
    memorySize: Array.isArray(afterMemory) ? afterMemory.length : -1,
    vectorSize: Array.isArray(afterVec) ? afterVec.length : -1,
    beforeMemorySize: Array.isArray(beforeMemory) ? beforeMemory.length : -1,
    beforeVectorSize: Array.isArray(beforeVec) ? beforeVec.length : -1
  };
}

async function phaseWeightStability() {
  const prompts = [
    "总结量子计算",
    "解释量子叠加",
    "比较量子与经典",
    "搜索量子纠错",
    "量子计算应用限制"
  ];

  for (let i = 0; i < prompts.length; i += 1) {
    try {
      await runAgent(`${prompts[i]} #${i}`);
    } catch {
      // ignore
    }
  }

  const tools = await readJson("tools.json");
  const strategies = await readJson("strategies.json");

  return { tools, strategies };
}

async function phaseFuseTests() {
  const originalConfigRaw = await fs.readFile(path.resolve(process.cwd(), "config.json"), "utf8");
  const cfg = JSON.parse(originalConfigRaw) as Json;
  const fuseResult: Record<string, unknown> = {};

  try {
    const cfgTimeout = JSON.parse(JSON.stringify(cfg)) as Json;
    (((cfgTimeout.models as Json).llm as Json).timeoutMs as number) = 1000;
    await fs.writeFile(path.resolve(process.cwd(), "config.json"), JSON.stringify(cfgTimeout, null, 2), "utf8");
    let timeoutErr = "";
    try {
      await runAgent("测试超时稳定性");
    } catch (e) {
      timeoutErr = e instanceof Error ? e.message : String(e);
    }
    fuseResult.llmTimeout = timeoutErr;

    const cfgEmbedDown = JSON.parse(JSON.stringify(cfg)) as Json;
    (((cfgEmbedDown.models as Json).embedding as Json).baseUrl as string) = "http://127.0.0.1:1/v1";
    await fs.writeFile(path.resolve(process.cwd(), "config.json"), JSON.stringify(cfgEmbedDown, null, 2), "utf8");
    let embedErr = "";
    try {
      await runAgent("测试embedding服务挂掉");
    } catch (e) {
      embedErr = e instanceof Error ? e.message : String(e);
    }
    fuseResult.embeddingDown = embedErr;
  } finally {
    await fs.writeFile(path.resolve(process.cwd(), "config.json"), originalConfigRaw, "utf8");
  }

  return fuseResult;
}

async function main() {
  const startedAt = Date.now();
  const result: Record<string, unknown> = {};

  result.embedding = await phaseEmbedding();
  result.tokenizer = await phaseTokenizer();
  result.llmStability = await phaseLLMStability();
  result.engine = await phaseDriftAndEngine();
  result.memory = await phaseMemoryPollution();
  result.weight = await phaseWeightStability();
  result.fuse = await phaseFuseTests();
  result.totalDurationMs = Date.now() - startedAt;

  console.log(JSON.stringify(result, null, 2));
}

main().catch((e) => {
  console.error("SYSTEM_TEST_FATAL", e);
  process.exitCode = 1;
});
