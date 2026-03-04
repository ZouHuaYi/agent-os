import { getStorageAdapter } from "./adapter";

export interface VersionedEnvelope<T> {
  schema: string;
  version: number;
  updatedAt: number;
  data: T;
}

interface StoreSpec<T> {
  path: string;
  backupPath?: string;
  schema: string;
  version: number;
  defaultData: T;
}

function isEnvelope<T>(value: unknown): value is VersionedEnvelope<T> {
  if (!value || typeof value !== "object") {
    return false;
  }
  const obj = value as Record<string, unknown>;
  return typeof obj.schema === "string"
    && typeof obj.version === "number"
    && typeof obj.updatedAt === "number"
    && "data" in obj;
}

function buildEnvelope<T>(spec: StoreSpec<T>, data: T): VersionedEnvelope<T> {
  return {
    schema: spec.schema,
    version: spec.version,
    updatedAt: Date.now(),
    data
  };
}

async function writeBackup(filePath: string, backupPath?: string): Promise<void> {
  if (!backupPath) {
    return;
  }
  const adapter = getStorageAdapter();
  try {
    await adapter.copyText(filePath, backupPath);
  } catch {
    // ignore backup failures for first write
  }
}

function parseJson(raw: string): unknown {
  return JSON.parse(raw.replace(/^\uFEFF/, ""));
}

export async function loadVersionedData<T>(spec: StoreSpec<T>): Promise<T> {
  const adapter = getStorageAdapter();
  try {
    const raw = await adapter.readText(spec.path);
    if (raw === null) {
      return spec.defaultData;
    }
    const parsed = parseJson(raw);

    if (isEnvelope<T>(parsed)) {
      if (parsed.schema === spec.schema && parsed.version === spec.version) {
        return parsed.data;
      }
      return spec.defaultData;
    }
    return spec.defaultData;
  } catch {
    return spec.defaultData;
  }
}

export async function saveVersionedData<T>(spec: StoreSpec<T>, data: T): Promise<void> {
  const adapter = getStorageAdapter();
  await writeBackup(spec.path, spec.backupPath);
  const envelope = buildEnvelope(spec, data);
  await adapter.writeText(spec.path, JSON.stringify(envelope, null, 2));
}

export async function updateVersionedData<T>(spec: StoreSpec<T>, next: (current: T) => T): Promise<T> {
  const current = await loadVersionedData(spec);
  const updated = next(current);
  await saveVersionedData(spec, updated);
  return updated;
}
