import { cosine, readVectorItems, VectorItem, writeVectorItems } from "./vectorStore";

const DECAY_LAMBDA_PER_DAY = 0.05;
const MIN_EFFECTIVE_WEIGHT = 0.2;
const CLUSTER_TRIGGER = 100;
const CLUSTER_SIMILARITY = 0.92;

function daysBetween(now: number, timestamp: number): number {
  return Math.max(0, (now - timestamp) / (24 * 60 * 60 * 1000));
}

function effectiveWeight(score: number, ageDays: number): number {
  return score * Math.exp(-DECAY_LAMBDA_PER_DAY * ageDays);
}

function summarizeCluster(items: VectorItem[]): string {
  const samples = items
    .slice(0, 3)
    .map((item) => String(item.metadata.result ?? "").slice(0, 80))
    .join(" | ");
  return `cluster(${items.length}): ${samples}`;
}

function pickRepresentative(items: VectorItem[], now: number): VectorItem {
  let best = items[0];
  let bestWeight = -1;

  for (const item of items) {
    const age = daysBetween(now, item.metadata.time);
    const w = effectiveWeight(item.metadata.score, age);
    if (w > bestWeight) {
      bestWeight = w;
      best = item;
    }
  }

  return {
    ...best,
    metadata: {
      ...best.metadata,
      effectiveWeight: Number(bestWeight.toFixed(4)),
      clusterSize: items.length,
      summary: summarizeCluster(items)
    }
  };
}

function clusterItems(items: VectorItem[]): VectorItem[][] {
  const clusters: VectorItem[][] = [];

  for (const item of items) {
    let attached = false;
    for (const cluster of clusters) {
      const pivot = cluster[0];
      if (cosine(item.vector, pivot.vector) >= CLUSTER_SIMILARITY) {
        cluster.push(item);
        attached = true;
        break;
      }
    }
    if (!attached) {
      clusters.push([item]);
    }
  }

  return clusters;
}

export async function runVectorMemoryDecayAndCluster(now = Date.now()): Promise<void> {
  const items = await readVectorItems();
  if (items.length === 0) {
    return;
  }

  const weighted = items
    .map((item) => {
      const ageDays = daysBetween(now, item.metadata.time);
      const ew = effectiveWeight(item.metadata.score, ageDays);
      return {
        item: {
          ...item,
          metadata: {
            ...item.metadata,
            effectiveWeight: Number(ew.toFixed(4)),
            clusterSize: 1,
            summary: item.metadata.summary
          }
        },
        ew
      };
    })
    .filter((x) => x.ew >= MIN_EFFECTIVE_WEIGHT)
    .sort((a, b) => b.ew - a.ew)
    .map((x) => x.item);

  if (weighted.length < CLUSTER_TRIGGER) {
    await writeVectorItems(weighted);
    return;
  }

  const clusters = clusterItems(weighted);
  const compacted = clusters.map((cluster) => pickRepresentative(cluster, now));
  await writeVectorItems(compacted);
}
