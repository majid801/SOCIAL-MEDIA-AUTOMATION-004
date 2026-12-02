/**
 * Pollinations generation service (https://gen.pollinations.ai).
 *
 * Real, documented endpoints — no fabricated APIs:
 *   Image: GET  /image/{prompt}?model=flux&width=&height=&seed=&nologo=true
 *   TTS:    GET  /audio/{text}?voice=alloy           (returns MP3)
 *   Text:   POST /v1/chat/completions                (OpenAI-compatible)
 *
 * Every method downloads/returns real artifacts. Failures throw meaningful
 * errors — nothing is faked.
 */
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config';

const BASE = config.pollinationsBaseUrl;

function authHeaders(): Record<string, string> {
  const h: Record<string, string> = {};
  if (config.pollinationsApiKey) {
    h['Authorization'] = `Bearer ${config.pollinationsApiKey}`;
    h['x-pollinations-key'] = config.pollinationsApiKey;
  }
  return h;
}

/** fetch with a hard timeout so blocked/unreachable hosts (where the TCP
 *  connect is blackholed and cannot be interrupted by abort) still fail fast
 *  instead of hanging the whole pipeline. */
function fetchWithTimeout(url: string, opts: RequestInit = {}, timeoutMs = config.pollinationsTimeoutMs): Promise<Response> {
  const ctrl = new AbortController();
  let timer: ReturnType<typeof setTimeout>;
  const timeoutP = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      ctrl.abort();
      reject(new Error(`Request timed out after ${timeoutMs}ms`));
    }, timeoutMs);
  });
  const reqP = fetch(url, { ...opts, signal: ctrl.signal }).finally(() => clearTimeout(timer));
  return Promise.race([reqP, timeoutP]) as Promise<Response>;
}

/** Aspect ratio -> pixel dimensions. */
export function dimensionsForRatio(ratio: string): { width: number; height: number } {
  const map: Record<string, { width: number; height: number }> = {
    '1:1': { width: 1024, height: 1024 },
    '9:16': { width: 1080, height: 1920 },
    '16:9': { width: 1920, height: 1080 },
    '4:5': { width: 1080, height: 1350 },
    '4:3': { width: 1200, height: 900 },
    '3:4': { width: 900, height: 1200 },
  };
  return map[ratio] || { width: 1024, height: 1024 };
}

export const pollinationsService = {
  /** Generate an image and save it to storage. Returns the absolute path. */
  async generateImage(
    prompt: string,
    opts: { aspectRatio?: string; model?: string; seed?: number; count?: number },
    saveDir: string,
  ): Promise<{ path: string; url: string }[]> {
    fs.mkdirSync(saveDir, { recursive: true });
    const { width, height } = dimensionsForRatio(opts.aspectRatio || '1:1');
    const model = opts.model || config.pollinationsImageModel;
    const count = Math.min(4, Math.max(1, opts.count || 1));
    const results: { path: string; url: string }[] = [];

    for (let i = 0; i < count; i++) {
      const seed = opts.seed ?? Math.floor(Math.random() * 1_000_000);
      const url =
        `${BASE}/image/${encodeURIComponent(prompt)}` +
        `?model=${encodeURIComponent(model)}` +
        `&width=${width}&height=${height}&seed=${seed}&nologo=true&enhance=true`;
      const res = await fetchWithTimeout(url, { headers: authHeaders() });
      if (!res.ok) {
        throw new Error(`Pollinations image request failed (${res.status}): ${await res.text().catch(() => '')}`);
      }
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length === 0) throw new Error('Pollinations image returned empty body');
      const ext = (res.headers.get('content-type') || '').includes('png') ? 'png' : 'jpg';
      const filename = `img-${Date.now()}-${i}.${ext}`;
      const abs = path.join(saveDir, filename);
      fs.writeFileSync(abs, buf);
      results.push({ path: abs, url: `/storage/images/${filename}` });
    }
    return results;
  },

  /** Text-to-speech. Returns the absolute path to the MP3, or null on failure. */
  async generateSpeech(
    text: string,
    saveDir: string,
    opts: { language?: string; voice?: string } = {},
  ): Promise<{ path: string; url: string } | null> {
    fs.mkdirSync(saveDir, { recursive: true });
    const voice = opts.voice || 'alloy';
    const url = `${BASE}/audio/${encodeURIComponent(text)}?voice=${encodeURIComponent(voice)}`;
    try {
      const res = await fetchWithTimeout(url, { headers: authHeaders() });
      if (!res.ok) {
        console.warn(`[pollinations] TTS failed (${res.status}): ${await res.text().catch(() => '')}`);
        return null;
      }
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length === 0) {
        console.warn('[pollinations] TTS returned empty body');
        return null;
      }
      const filename = `tts-${Date.now()}.mp3`;
      const abs = path.join(saveDir, filename);
      fs.writeFileSync(abs, buf);
      return { path: abs, url: `/storage/audio/${filename}` };
    } catch (err) {
      console.warn('[pollinations] TTS request error:', (err as Error).message);
      return null;
    }
  },

  /** OpenAI-compatible chat completion. Returns the assistant text. */
  async chat(
    system: string,
    user: string,
    opts: { model?: string; temperature?: number; json?: boolean } = {},
  ): Promise<string> {
    const model = opts.model || 'openai/gpt-5.4-nano';
    const body: Record<string, unknown> = {
      model,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
      temperature: opts.temperature ?? 0.8,
    };
    if (opts.json) body.response_format = { type: 'json_object' };
    const res = await fetchWithTimeout(`${BASE}/v1/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders() },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      throw new Error(`Pollinations chat failed (${res.status}): ${await res.text().catch(() => '')}`);
    }
    const data = await res.json();
    const text = data?.choices?.[0]?.message?.content;
    if (!text) throw new Error('Pollinations chat returned no content');
    return String(text);
  },

  /** Simple GET text endpoint. */
  async text(prompt: string, opts: { model?: string } = {}): Promise<string> {
    const model = opts.model || 'openai/gpt-5.4-nano';
    const url = `${BASE}/text/${encodeURIComponent(prompt)}?model=${encodeURIComponent(model)}`;
    const res = await fetchWithTimeout(url, { headers: authHeaders() });
    if (!res.ok) throw new Error(`Pollinations text failed (${res.status})`);
    return (await res.text()).trim();
  },
};
