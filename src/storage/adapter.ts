import fs from "node:fs/promises";
import fsSync from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { getAppConfig } from "../config/appConfig";

export interface StorageAdapter {
  readText(key: string): Promise<string | null>;
  writeText(key: string, value: string): Promise<void>;
  copyText(fromKey: string, toKey: string): Promise<void>;
}

class FileStorageAdapter implements StorageAdapter {
  async readText(key: string): Promise<string | null> {
    try {
      return await fs.readFile(key, "utf8");
    } catch {
      return null;
    }
  }

  async writeText(key: string, value: string): Promise<void> {
    await fs.mkdir(path.dirname(key), { recursive: true });
    await fs.writeFile(key, value, "utf8");
  }

  async copyText(fromKey: string, toKey: string): Promise<void> {
    const value = await this.readText(fromKey);
    if (value === null) {
      throw new Error(`source key not found: ${fromKey}`);
    }
    await this.writeText(toKey, value);
  }
}

class SqliteStorageAdapter implements StorageAdapter {
  private readonly db: Database.Database;
  private readonly keyPrefix: string;

  constructor(dbPath: string) {
    const resolved = path.resolve(process.cwd(), dbPath);
    const dir = path.dirname(resolved);
    fsSync.mkdirSync(dir, { recursive: true });
    this.keyPrefix = path.resolve(process.cwd());
    this.db = new Database(resolved);
    this.db.pragma("journal_mode = WAL");
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS storage_blobs (
        k TEXT PRIMARY KEY,
        v TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_storage_blobs_updated ON storage_blobs(updated_at);
    `);
  }

  private normalizeKey(key: string): string {
    const absolute = path.resolve(key);
    const relative = path.relative(this.keyPrefix, absolute);
    return relative.split("\\").join("/");
  }

  async readText(key: string): Promise<string | null> {
    const k = this.normalizeKey(key);
    const row = this.db.prepare("SELECT v FROM storage_blobs WHERE k = ?").get(k) as { v: string } | undefined;
    if (row) {
      return row.v;
    }

    // One-way seed: if file exists on disk, import it into sqlite.
    try {
      const fromFile = await fs.readFile(key, "utf8");
      this.db.prepare(
        "INSERT INTO storage_blobs(k, v, updated_at) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET v=excluded.v, updated_at=excluded.updated_at"
      ).run(k, fromFile, Date.now());
      return fromFile;
    } catch {
      return null;
    }
  }

  async writeText(key: string, value: string): Promise<void> {
    const k = this.normalizeKey(key);
    this.db.prepare(
      "INSERT INTO storage_blobs(k, v, updated_at) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET v=excluded.v, updated_at=excluded.updated_at"
    ).run(k, value, Date.now());
  }

  async copyText(fromKey: string, toKey: string): Promise<void> {
    const value = await this.readText(fromKey);
    if (value === null) {
      throw new Error(`source key not found: ${fromKey}`);
    }
    await this.writeText(toKey, value);
  }
}

let cachedAdapter: StorageAdapter | null = null;
let cachedSignature = "";

export function getStorageAdapter(): StorageAdapter {
  const cfg = getAppConfig().storage;
  const signature = `${cfg.provider}:${cfg.sqlitePath}`;
  if (cachedAdapter && cachedSignature === signature) {
    return cachedAdapter;
  }

  if (cfg.provider === "sqlite") {
    cachedAdapter = new SqliteStorageAdapter(cfg.sqlitePath);
    cachedSignature = signature;
    return cachedAdapter;
  }

  cachedAdapter = new FileStorageAdapter();
  cachedSignature = signature;
  return cachedAdapter;
}
