/**
 * Media library service.
 *
 * Saves generated files under STORAGE_DIR and records metadata in the JSON DB.
 * Files are served statically at /storage (see index.ts) so the frontend and
 * Publora uploads can reference them via /storage/... paths.
 */
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config';
import { db, type MediaRecord } from '../db';
import { v4 as uuid } from 'uuid';

function subdir(type: 'image' | 'video' | 'audio'): string {
  const dir = path.join(config.storageDir, type === 'image' ? 'images' : type === 'video' ? 'videos' : 'audio');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export const mediaService = {
  save(
    type: 'image' | 'video' | 'audio',
    buffer: Buffer,
    opts: { ext?: string; prompt?: string; model?: string; tags?: string[]; mime?: string; width?: number; height?: number; duration?: number },
  ): MediaRecord {
    const ext = (opts.ext || (type === 'image' ? 'jpg' : type === 'video' ? 'mp4' : 'mp3')).replace(/^\./, '');
    const filename = `${type}-${Date.now()}-${uuid().slice(0, 8)}.${ext}`;
    const dir = subdir(type);
    const abs = path.join(dir, filename);
    fs.writeFileSync(abs, buffer);
    const record: MediaRecord = {
      id: uuid(),
      type,
      filename,
      url: `/storage/${type === 'image' ? 'images' : type === 'video' ? 'videos' : 'audio'}/${filename}`,
      absolutePath: abs,
      mime: opts.mime || (type === 'image' ? 'image/jpeg' : type === 'video' ? 'video/mp4' : 'audio/mpeg'),
      width: opts.width,
      height: opts.height,
      duration: opts.duration,
      prompt: opts.prompt,
      model: opts.model,
      tags: opts.tags,
      createdAt: new Date().toISOString(),
    };
    db.insert('media', record);
    return record;
  },

  saveFromPath(
    type: 'image' | 'video' | 'audio',
    absPath: string,
    opts: { prompt?: string; model?: string; tags?: string[]; mime?: string; width?: number; height?: number; duration?: number },
  ): MediaRecord {
    const buffer = fs.readFileSync(absPath);
    const ext = path.extname(absPath).replace(/^\./, '');
    return this.save(type, buffer, { ...opts, ext });
  },

  list(): MediaRecord[] {
    return [...db.list('media')].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  },

  get(id: string): MediaRecord | undefined {
    return db.find('media', id);
  },

  remove(id: string): boolean {
    const m = db.find('media', id);
    if (m && fs.existsSync(m.absolutePath)) {
      try { fs.unlinkSync(m.absolutePath); } catch { /* best effort */ }
    }
    return db.remove('media', id);
  },

  absPath(url: string): string | null {
    // /storage/images/x.jpg -> absolute path
    if (!url.startsWith('/storage/')) return null;
    return path.join(config.storageDir, url.replace('/storage/', ''));
  },
};
