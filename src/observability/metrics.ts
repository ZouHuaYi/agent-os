import path from "node:path";
import { loadVersionedData, saveVersionedData } from "../storage/versionedStore";

const METRICS_PATH = path.resolve(process.cwd(), "storage/metrics.json");
const METRICS_BACKUP_PATH = path.resolve(process.cwd(), "storage/metrics.last.json");

interface CounterMetric {
  count: number;
  updatedAt: number;
}

interface LatencyMetric {
  count: number;
  totalMs: number;
  maxMs: number;
  p95EstimateMs: number;
  updatedAt: number;
}

interface MetricsData {
  counters: Record<string, CounterMetric>;
  latencies: Record<string, LatencyMetric>;
}

const METRICS_SPEC = {
  path: METRICS_PATH,
  backupPath: METRICS_BACKUP_PATH,
  schema: "agentos.metrics",
  version: 1,
  defaultData: {
    counters: {},
    latencies: {}
  } as MetricsData
};

let loaded = false;
let cache: MetricsData = { counters: {}, latencies: {} };
let writing = false;

function metricKey(name: string, tags?: Record<string, string | number | boolean>): string {
  if (!tags || Object.keys(tags).length === 0) {
    return name;
  }
  const suffix = Object.entries(tags)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${String(v)}`)
    .join(",");
  return `${name}{${suffix}}`;
}

async function ensureLoaded(): Promise<void> {
  if (loaded) {
    return;
  }
  cache = await loadVersionedData(METRICS_SPEC);
  loaded = true;
}

async function flush(): Promise<void> {
  if (writing) {
    return;
  }
  writing = true;
  try {
    await saveVersionedData(METRICS_SPEC, cache);
  } finally {
    writing = false;
  }
}

export async function incrementCounter(
  name: string,
  tags?: Record<string, string | number | boolean>,
  by = 1
): Promise<void> {
  await ensureLoaded();
  const key = metricKey(name, tags);
  const now = Date.now();
  const existing = cache.counters[key];
  cache.counters[key] = {
    count: (existing?.count ?? 0) + by,
    updatedAt: now
  };
  await flush();
}

export async function recordLatency(
  name: string,
  ms: number,
  tags?: Record<string, string | number | boolean>
): Promise<void> {
  await ensureLoaded();
  const key = metricKey(name, tags);
  const now = Date.now();
  const value = Math.max(0, Math.round(ms));
  const existing = cache.latencies[key];

  if (!existing) {
    cache.latencies[key] = {
      count: 1,
      totalMs: value,
      maxMs: value,
      p95EstimateMs: value,
      updatedAt: now
    };
  } else {
    const nextCount = existing.count + 1;
    const ewmaP95 = Math.round(existing.p95EstimateMs * 0.9 + value * 0.1);
    cache.latencies[key] = {
      count: nextCount,
      totalMs: existing.totalMs + value,
      maxMs: Math.max(existing.maxMs, value),
      p95EstimateMs: Math.max(ewmaP95, value > existing.p95EstimateMs ? ewmaP95 : existing.p95EstimateMs),
      updatedAt: now
    };
  }

  await flush();
}

