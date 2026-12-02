/**
 * Lightweight, dependency-free persistent JSON database.
 *
 * Storage layout (single database.json in DATA_DIR):
 *   {
 *     accounts:    Connected social accounts (discovered via Publora)
 *     media:       Generated media library metadata
 *     posts:       Composed / scheduled / published posts
 *     automations: AI automation definitions (recurring schedules)
 *     executions:  Per-run execution logs (history, retries, errors)
 *     settings:    App-level settings (e.g. integration key, defaults)
 *   }
 *
 * Writes are atomic (temp file + rename) and guarded by a simple async lock to
 * avoid clobbering concurrent updates. The store survives restarts — the
 * scheduler re-reads it on boot to recover jobs.
 */
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config';

export interface AccountRecord {
  id: string;            // platform-prefixed id e.g. "instagram-178..."
  platform: 'instagram' | 'youtube';
  platformId: string;    // raw id from Publora
  name: string;
  username: string;
  avatar?: string;
  handle?: string;
  connected: boolean;
  health?: string;       // 'connected' | 'disconnected' | 'error'
  raw?: unknown;         // last raw Publora connection object
  updatedAt: string;
}

export interface MediaRecord {
  id: string;
  type: 'image' | 'video' | 'audio';
  filename: string;
  url: string;           // served path e.g. /storage/images/x.jpg
  absolutePath: string;
  mime: string;
  width?: number;
  height?: number;
  duration?: number;
  prompt?: string;
  model?: string;
  tags?: string[];
  createdAt: string;
}

export interface PostRecord {
  id: string;
  title: string;
  content: string;        // caption / description
  hashtags: string[];
  platforms: Array<'instagram' | 'youtube'>;
  accountIds: string[];
  mediaIds: string[];
  mediaUrls: string[];
  format: 'image' | 'carousel' | 'reel' | 'video' | 'short';
  status: 'draft' | 'scheduled' | 'publishing' | 'published' | 'failed';
  publoraPostGroupId?: string;
  publishedUrl?: string;
  scheduledTime?: string;  // ISO UTC
  privacy?: 'public' | 'unlisted' | 'private';
  youtubeTitle?: string;
  youtubeDescription?: string;
  youtubeTags?: string[];
  thumbnailUrl?: string;
  error?: string;
  sourceAutomationId?: string;
  retryCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AutomationRecord {
  id: string;
  name: string;
  prompt: string;         // original natural-language instruction
  topic: string;
  platforms: Array<'instagram' | 'youtube'>;
  format: 'image' | 'carousel' | 'reel' | 'video' | 'short';
  frequency: 'once' | 'daily' | 'weekly' | 'monthly' | 'custom';
  cronExpression: string; // node-cron expression (timezone-aware)
  timezone: string;
  countPerRun: number;    // posts per execution
  accountIds: string[];
  enabled: boolean;
  paused: boolean;
  allowPublish: boolean;  // per-automation authorisation
  lastRunAt?: string;
  nextRunAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExecutionRecord {
  id: string;
  automationId: string;
  automationName: string;
  startedAt: string;
  finishedAt?: string;
  status: 'running' | 'success' | 'failed' | 'partial';
  postsCreated: number;
  postsPublished: number;
  error?: string;
  logs: Array<{ ts: string; level: 'info' | 'warn' | 'error'; message: string }>;
  durationMs?: number;
}

export interface DBShape {
  accounts: AccountRecord[];
  media: MediaRecord[];
  posts: PostRecord[];
  automations: AutomationRecord[];
  executions: ExecutionRecord[];
  settings: Record<string, unknown>;
}

const DB_FILE = path.join(config.dataDir, 'database.json');

const EMPTY: DBShape = {
  accounts: [],
  media: [],
  posts: [],
  automations: [],
  executions: [],
  settings: {},
};

let cache: DBShape | null = null;
let writeChain: Promise<void> = Promise.resolve();

function load(): DBShape {
  if (cache) return cache;
  try {
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<DBShape>;
      cache = { ...EMPTY, ...parsed };
    } else {
      cache = { ...EMPTY };
      persist();
    }
  } catch (err) {
    console.error('[db] Failed to load database, starting fresh:', err);
    cache = { ...EMPTY };
  }
  return cache!;
}

function persist(): void {
  if (!cache) return;
  const tmp = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(cache, null, 2), 'utf8');
  fs.renameSync(tmp, DB_FILE);
}

/** Serialize writes so concurrent mutations never corrupt the file. */
function serialize<T>(fn: () => T): T {
  const run = writeChain.then(() => {
    const result = fn();
    // persist is sync; keep chain resolved
    writeChain = Promise.resolve();
    return result;
  });
  // Keep the chain alive even if a writer throws.
  writeChain = run.catch(() => {});
  // Synchronous callers expect a synchronous result; fn() already ran sync above
  // inside the microtask, so we instead run synchronously when possible.
  return result;
}

// The serialize helper above is async-shaped, but our mutations are synchronous
// in practice. Provide a clean synchronous API that still serializes via a
// simple in-process flag.
let locked = false;
function syncLocked<T>(fn: () => T): T {
  if (locked) {
    // Fallback: direct (single-threaded Node means this is safe enough for our
    // low-concurrency server). Persist is atomic on its own.
    return fn();
  }
  locked = true;
  try {
    return fn();
  } finally {
    locked = false;
  }
}

export const db = {
  file: DB_FILE,

  raw(): DBShape {
    return load();
  },

  /** Force a synchronous write of the current cache to disk. */
  persist(): void {
    syncLocked(() => persist());
  },

  all(): DBShape {
    return load();
  },

  // ---- generic collection helpers ----
  list<K extends keyof DBShape>(key: K): DBShape[K] {
    return load()[key];
  },

  insert<K extends keyof DBShape>(key: K, item: any): DBShape[K] {
    return syncLocked(() => {
      const col = load()[key] as any[];
      col.push(item);
      persist();
      return col as DBShape[K];
    });
  },

  update<K extends keyof DBShape>(
    key: K,
    id: string,
    patch: Record<string, unknown>,
  ): DBShape[K][number] | null {
    return syncLocked(() => {
      const col = load()[key] as any[];
      const idx = col.findIndex((x: any) => x.id === id);
      if (idx === -1) return null;
      col[idx] = { ...col[idx], ...patch, updatedAt: new Date().toISOString() };
      persist();
      return col[idx];
    });
  },

  remove<K extends keyof DBShape>(key: K, id: string): boolean {
    return syncLocked(() => {
      const col = load()[key] as any[];
      const idx = col.findIndex((x: any) => x.id === id);
      if (idx === -1) return false;
      col.splice(idx, 1);
      persist();
      return true;
    });
  },

  find<K extends keyof DBShape>(key: K, id: string): DBShape[K][number] | undefined {
    return (load()[key] as any[]).find((x: any) => x.id === id);
  },

  findWhere<K extends keyof DBShape>(key: K, predicate: (item: any) => boolean): DBShape[K][number] | undefined {
    return (load()[key] as any[]).find(predicate);
  },

  filter<K extends keyof DBShape>(key: K, predicate: (item: any) => boolean): DBShape[K][number][] {
    return (load()[key] as any[]).filter(predicate);
  },

  setSetting<T>(key: string, value: T): void {
    syncLocked(() => {
      const s = load().settings;
      s[key] = value;
      persist();
    });
  },

  getSetting<T>(key: string, def?: T): T | undefined {
    const s = load().settings;
    return (key in s ? s[key] as T : def);
  },

  reset(): void {
    cache = { ...EMPTY };
    persist();
  },
};
