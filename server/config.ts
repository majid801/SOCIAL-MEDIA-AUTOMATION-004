/**
 * Centralised runtime configuration.
 *
 * All secrets are read from environment variables (loaded via dotenv from the
 * app-root .env). No secret is ever exposed to the frontend — the frontend only
 * ever talks to the local /api proxy.
 */
import dotenv from 'dotenv';
import path from 'node:path';
import fs from 'node:fs';

// Load .env from the application root (works for both `tsx` dev and the built
// bundle run from dist-server, since process.cwd() is the app root in both).
dotenv.config();

const appRoot = process.cwd();

function bool(v: string | undefined, def: boolean): boolean {
  if (v === undefined) return def;
  return ['1', 'true', 'yes', 'on'].includes(v.toLowerCase());
}

function ensureDir(p: string): string {
  if (!fs.existsSync(p)) fs.mkdirSync(p, { recursive: true });
  return p;
}

const dataDir = ensureDir(path.resolve(appRoot, process.env.DATA_DIR || './data'));
const storageDir = ensureDir(path.resolve(appRoot, process.env.STORAGE_DIR || './storage'));

export const config = {
  appRoot,
  dataDir,
  storageDir,

  port: parseInt(process.env.PORT || '4000', 10),
  // Bind 0.0.0.0 by default so the app is reachable from the preview host and
  // from the network. Set HOST=127.0.0.1 to restrict to localhost.
  host: process.env.HOST || '0.0.0.0',
  baseUrl: process.env.BASE_URL || `http://localhost:${process.env.PORT || '4000'}`,

  // --- Publora (real Instagram + YouTube publishing) ---
  publoraApiKey: process.env.PUBLORA_API_KEY || '',
  publoraBaseUrl: process.env.PUBLORA_BASE_URL || 'https://api.publora.com/api/v1',
  // Mock mode simulates the Publora API in-memory so the full pipeline can be
  // tested WITHOUT touching real accounts. Never enable in production with a
  // real key unless you intend to publish.
  publoraMock: bool(process.env.PUBLORA_MOCK, false),

  // --- Content / generation engines ---
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-2.0-flash',
  pollinationsApiKey: process.env.POLLINATIONS_API_KEY || '',
  pollinationsBaseUrl: process.env.POLLINATIONS_BASE_URL || 'https://gen.pollinations.ai',
  pollinationsImageModel: process.env.POLLINATIONS_IMAGE_MODEL || 'flux',
  pollinationsTimeoutMs: parseInt(process.env.POLLINATIONS_TIMEOUT_MS || '25000', 10),

  // --- Scheduling / safety ---
  defaultTimezone: process.env.DEFAULT_TIMEZONE || 'Asia/Kolkata',
  // When false, the scheduler creates DRAFT posts only and never calls the real
  // Publora publish path. Use for safe testing. Default true so that authorised
  // automations publish for real once a Publora key + connected accounts exist.
  allowPublish: bool(process.env.ALLOW_PUBLISH, true),
  // Catch-up window (minutes) for missed runs after a restart.
  catchUpWindowMinutes: parseInt(process.env.CATCHUP_WINDOW_MINUTES || '120', 10),
  // Max automatic retry attempts for a failed publish/execution.
  maxRetries: parseInt(process.env.MAX_RETRIES || '3', 10),

  ffmpegPath: process.env.FFMPEG_PATH || '',
  ffprobePath: process.env.FFPROBE_PATH || '',
};

export type AppConfig = typeof config;
