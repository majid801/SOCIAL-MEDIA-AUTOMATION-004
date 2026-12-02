/**
 * API route definitions for AI Media Studio.
 *
 * All routes are mounted under /api. Secrets (Publora key, LLM keys) live only
 * in the backend environment — the frontend talks to these local endpoints.
 */
import { Router, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { config } from './config';
import { db, type PostRecord } from './db';
import { v4 as uuid } from 'uuid';
import { ffmpegService } from './services/ffmpeg';
import { pollinationsService, dimensionsForRatio } from './services/pollinations';
import { contentService } from './services/content';
import { researchService } from './services/research';
import { mediaService } from './services/media';
import { publoraService } from './services/publora';
import { automationService, generateMedia } from './services/automation';
import { scheduler } from './services/scheduler';

export const api = Router();

// Multer for manual media uploads into the library.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 100 * 1024 * 1024 }, // 100 MB
});

function ok(res: Response, data: unknown) {
  res.json({ success: true, ...data });
}
function fail(res: Response, status: number, message: string) {
  res.status(status).json({ success: false, error: message });
}

// ---------------------------------------------------------------------------
// Health & diagnostics
// ---------------------------------------------------------------------------
api.get('/health', async (_req, res) => {
  const ffmpeg = await ffmpegService.checkHealth();
  ok(res, {
    ffmpeg,
    publora: { configured: publoraService.isConfigured(), mock: publoraService.isMock() },
    content: { gemini: !!config.geminiApiKey, pollinations: !!config.pollinationsApiKey || true },
    timezone: config.defaultTimezone,
    allowPublish: config.allowPublish,
    accounts: db.list('accounts').length,
    automations: db.list('automations').length,
    posts: db.list('posts').length,
    media: db.list('media').length,
    uptime: Math.round(process.uptime()),
  });
});

// ---------------------------------------------------------------------------
// Media library
// ---------------------------------------------------------------------------
api.get('/media', (_req, res) => {
  ok(res, { media: mediaService.list() });
});

api.delete('/media/:id', (req, res) => {
  if (mediaService.remove(req.params.id)) ok(res, { removed: true });
  else fail(res, 404, 'Media not found');
});

api.post('/media/upload', upload.array('files', 10), (req, res) => {
  const files = req.files as Express.Multer.File[] | undefined;
  if (!files || !files.length) return fail(res, 400, 'No files provided');
  const saved = files.map((f) => {
    const isImage = /^image\//.test(f.mimetype);
    const isVideo = /^video\//.test(f.mimetype);
    const type = isVideo ? 'video' as const : isImage ? 'image' as const : 'audio' as const;
    return mediaService.save(type, f.buffer, { ext: path.extname(f.originalname).replace('.', ''), mime: f.mimetype });
  });
  ok(res, { media: saved });
});

// ---------------------------------------------------------------------------
// Generation endpoints (Media Studio capabilities)
// ---------------------------------------------------------------------------
api.post('/generate/image', async (req, res) => {
  try {
    const { prompt, aspectRatio, model, count } = req.body || {};
    if (!prompt) return fail(res, 400, 'prompt is required');
    const ratio = aspectRatio || '1:1';
    const { width, height } = dimensionsForRatio(ratio);
    const imgs = await pollinationsService.generateImage(prompt, { aspectRatio: ratio, model, count: count || 1 }, path.join(config.storageDir, 'temp'));
    const saved = imgs.map((i) => {
      const rec = mediaService.saveFromPath('image', i.path, { prompt, model: model || 'flux', width, height });
      return rec;
    });
    ok(res, { media: saved, count: saved.length });
  } catch (err) {
    fail(res, 500, (err as Error).message);
  }
});

api.post('/generate/voiceover', async (req, res) => {
  try {
    const { text, language } = req.body || {};
    if (!text) return fail(res, 400, 'text is required');
    const tts = await pollinationsService.generateSpeech(text, path.join(config.storageDir, 'temp'), { language });
    if (!tts) return fail(res, 502, 'Text-to-speech is unavailable (Pollinations TTS failed).');
    const rec = mediaService.saveFromPath('audio', tts.path, { prompt: text.slice(0, 120), model: 'pollinations-tts' });
    ok(res, { media: rec });
  } catch (err) {
    fail(res, 500, (err as Error).message);
  }
});

api.post('/generate/audio', async (req, res) => {
  try {
    const { genre, duration } = req.body || {};
    const dur = Math.max(1, Math.min(120, Number(duration) || 5));
    const out = path.join(config.storageDir, 'temp', `audio-${Date.now()}.m4a`);
    await ffmpegService.synthMusic(out, { duration: dur, genre });
    const rec = mediaService.saveFromPath('audio', out, { prompt: `${genre || 'cinematic'} music`, model: 'ffmpeg-synth' });
    ok(res, { media: rec });
  } catch (err) {
    fail(res, 500, (err as Error).message);
  }
});

api.post('/generate/text-to-video', async (req, res) => {
  try {
    const { prompt, duration, aspectRatio, musicGenre } = req.body || {};
    if (!prompt) return fail(res, 400, 'prompt is required');
    const dur = Math.max(1, Math.min(30, Number(duration) || 4));
    const ratio = aspectRatio || '16:9';
    const { width, height } = dimensionsForRatio(ratio);
    // Generate a base image, then render motion + music.
    const imgs = await pollinationsService.generateImage(prompt, { aspectRatio: ratio }, path.join(config.storageDir, 'temp'));
    const motionOut = path.join(config.storageDir, 'temp', `t2v-${Date.now()}.mp4`);
    await ffmpegService.renderImageMotion(imgs[0].path, motionOut, { duration: dur, width, height });
    const musicOut = path.join(config.storageDir, 'temp', `music-${Date.now()}.m4a`);
    await ffmpegService.synthMusic(musicOut, { duration: dur, genre: musicGenre });
    const finalOut = path.join(config.storageDir, 'temp', `t2v-final-${Date.now()}.mp4`);
    await ffmpegService.mixAudio(null, musicOut, finalOut, { duration: dur });
    const probe = await ffmpegService.probe(finalOut);
    const rec = mediaService.saveFromPath('video', finalOut, { prompt, model: 'ffmpeg-motion', duration: probe.duration, width, height });
    ok(res, { media: rec });
  } catch (err) {
    fail(res, 500, (err as Error).message);
  }
});

api.post('/generate/reels', async (req, res) => {
  try {
    const { topic, niche, musicGenre, voiceLanguage, subtitles } = req.body || {};
    if (!topic) return fail(res, 400, 'topic is required');
    const pack = await contentService.generate(topic, niche);
    const format = subtitles === false ? 'reel' : 'reel';
    const { media, warnings } = await generateMedia(pack, format);
    ok(res, { media: media[0], warnings, content: pack, engine: pack.engine });
  } catch (err) {
    fail(res, 500, (err as Error).message);
  }
});

// ---------------------------------------------------------------------------
// Content research
// ---------------------------------------------------------------------------
api.post('/research', async (req, res) => {
  try {
    const { topic } = req.body || {};
    if (!topic) return fail(res, 400, 'topic is required');
    const result = await researchService.research(topic);
    ok(res, { research: result });
  } catch (err) {
    fail(res, 500, (err as Error).message);
  }
});

api.post('/research/generate', async (req, res) => {
  try {
    const { topic, niche } = req.body || {};
    if (!topic) return fail(res, 400, 'topic is required');
    const [research, content] = await Promise.all([
      researchService.research(topic),
      contentService.generate(topic, niche),
    ]);
    ok(res, { research, content });
  } catch (err) {
    fail(res, 500, (err as Error).message);
  }
});

// ---------------------------------------------------------------------------
// Connected social accounts (Publora)
// ---------------------------------------------------------------------------
api.get('/social/accounts', async (_req, res) => {
  try {
    const accounts = db.list('accounts');
    // If none stored yet, attempt discovery.
    if (accounts.length === 0 && publoraService.isConfigured()) {
      await publoraService.discoverAccounts();
    }
    ok(res, { accounts: db.list('accounts'), mock: publoraService.isMock(), configured: publoraService.isConfigured() });
  } catch (err) {
    fail(res, 500, (err as Error).message);
  }
});

api.post('/social/accounts/refresh', async (_req, res) => {
  try {
    if (!publoraService.isConfigured()) return fail(res, 400, 'Publora is not configured (set PUBLORA_API_KEY or PUBLORA_MOCK).');
    const accounts = await publoraService.discoverAccounts();
    ok(res, { accounts });
  } catch (err) {
    fail(res, 500, (err as Error).message);
  }
});

api.post('/social/accounts/test/:id', async (req, res) => {
  try {
    const result = await publoraService.testConnection(req.params.id);
    ok(res, { id: req.params.id, ...result });
  } catch (err) {
    fail(res, 500, (err as Error).message);
  }
});

api.post('/social/accounts/disconnect', (req, res) => {
  const { id } = req.body || {};
  const acct = db.find('accounts', id);
  if (!acct) return fail(res, 404, 'Account not found');
  db.update('accounts', id, { connected: false, health: 'disconnected' });
  ok(res, { account: db.find('accounts', id) });
});

api.post('/social/accounts/reconnect', async (req, res) => {
  try {
    const { id } = req.body || {};
    if (!publoraService.isConfigured()) return fail(res, 400, 'Publora is not configured.');
    const accounts = await publoraService.discoverAccounts();
    const updated = accounts.find((a) => a.id === id) || db.find('accounts', id);
    ok(res, { account: updated });
  } catch (err) {
    fail(res, 500, (err as Error).message);
  }
});

api.get('/social/posts', async (_req, res) => {
  // Publishing history from Publora (real published posts).
  try {
    if (!publoraService.isConfigured()) return ok(res, { posts: db.list('posts'), live: false });
    // We surface local posts (which include real postGroupIds + statuses) as the
    // authoritative history; Publora list-posts could be wired here too.
    ok(res, { posts: db.list('posts'), live: true });
  } catch (err) {
    fail(res, 500, (err as Error).message);
  }
});

// ---------------------------------------------------------------------------
// AI Automation
// ---------------------------------------------------------------------------
api.post('/automation/parse', (req, res) => {
  try {
    const { prompt } = req.body || {};
    if (!prompt) return fail(res, 400, 'prompt is required');
    const plan = automationService.parsePrompt(prompt);
    ok(res, { plan });
  } catch (err) {
    fail(res, 500, (err as Error).message);
  }
});

api.post('/automation/create', async (req, res) => {
  try {
    const { prompt, accountIds, allowPublish } = req.body || {};
    if (!prompt) return fail(res, 400, 'prompt is required');
    const plan = automationService.parsePrompt(prompt);
    plan.allowPublish = allowPublish ?? config.allowPublish;
    const accounts = accountIds && accountIds.length
      ? accountIds
      : db.filter('accounts', (a) => plan.platforms.includes(a.platform) && a.connected).map((a) => a.id);
    const automation = automationService.createAutomationFromPlan(plan, accounts);
    automation.prompt = prompt;
    db.update('automations', automation.id, { prompt });
    scheduler.register(automation);
    ok(res, { automation: scheduler.listWithNext().find((a) => a.id === automation.id) || automation });
  } catch (err) {
    fail(res, 500, (err as Error).message);
  }
});

api.get('/automation', (_req, res) => {
  ok(res, { automations: scheduler.listWithNext() });
});

api.post('/automation/:id/run', async (req, res) => {
  try {
    const automation = db.find('automations', req.params.id);
    if (!automation) return fail(res, 404, 'Automation not found');
    // Run synchronously so the response reflects the result.
    const exec = await automationService.runAutomation(automation, 'manual');
    ok(res, { execution: exec });
  } catch (err) {
    fail(res, 500, (err as Error).message);
  }
});

api.post('/automation/:id/pause', (req, res) => {
  scheduler.pause(req.params.id);
  ok(res, { automation: db.find('automations', req.params.id) });
});

api.post('/automation/:id/resume', (req, res) => {
  scheduler.resume(req.params.id);
  ok(res, { automation: scheduler.listWithNext().find((a) => a.id === req.params.id) });
});

api.delete('/automation/:id', (req, res) => {
  scheduler.remove(req.params.id);
  if (db.remove('automations', req.params.id)) ok(res, { removed: true });
  else fail(res, 404, 'Automation not found');
});

api.get('/automation/history', (req, res) => {
  const limit = Math.min(200, parseInt(req.query.limit as string) || 100);
  const execs = [...db.list('executions')]
    .sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1))
    .slice(0, limit);
  ok(res, { executions: execs });
});

api.get('/automation/executions/:id', (req, res) => {
  const exec = db.find('executions', req.params.id);
  if (!exec) return fail(res, 404, 'Execution not found');
  ok(res, { execution: exec });
});

// ---------------------------------------------------------------------------
// Posts (composer, calendar, scheduled, published, failed)
// ---------------------------------------------------------------------------
api.get('/posts', (req, res) => {
  const status = req.query.status as string | undefined;
  let posts = [...db.list('posts')].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  if (status && status !== 'all') posts = posts.filter((p) => p.status === status);
  ok(res, { posts });
});

api.get('/posts/:id', (req, res) => {
  const post = db.find('posts', req.params.id);
  if (!post) return fail(res, 404, 'Post not found');
  ok(res, { post });
});

/** Compose a post manually (Post Composer). */
api.post('/posts', async (req, res) => {
  try {
    const {
      title, content, hashtags, platforms, accountIds, mediaIds, format,
      scheduledTime, privacy, youtubeTitle, youtubeDescription, youtubeTags,
      action,
    } = req.body || {};
    if (!content) return fail(res, 400, 'content is required');
    if (!platforms || !platforms.length) return fail(res, 400, 'At least one platform is required');
    const accounts = (accountIds && accountIds.length ? accountIds : []).filter((id: string) => db.find('accounts', id)?.connected);
    if (accounts.length === 0) return fail(res, 400, 'No connected accounts selected');
    const mediaRecs = (mediaIds || []).map((id: string) => mediaService.get(id)).filter(Boolean);

    const now = new Date().toISOString();
    const pubSettings: Record<string, unknown> = {};
    const postPlatforms = platforms as Array<'instagram' | 'youtube'>;
    if (postPlatforms.includes('instagram')) pubSettings.instagram = { aiGenerated: true, ...(format === 'reel' ? { videoType: 'REELS' } : {}) };
    if (postPlatforms.includes('youtube')) pubSettings.youtube = {
      privacy: privacy || 'public', title: youtubeTitle || title || content.slice(0, 60), madeForKids: false, aiGenerated: true, tags: youtubeTags || [],
    };

    let publoraPostGroupId: string | undefined;
    let status: PostRecord['status'] = 'draft';
    let publishedUrl: string | undefined;
    const publishNow = action === 'publish';
    const doSchedule = action === 'schedule' && scheduledTime;

    if (publishNow || doSchedule) {
      const created = await publoraService.createPost({ content, platforms: accounts, scheduledTime: doSchedule ? scheduledTime : null, platformSettings: pubSettings, idempotencyKey: `compose-${Date.now()}` });
      publoraPostGroupId = created.postGroupId;
      for (const m of mediaRecs) {
        const abs = mediaService.absPath(m.url);
        if (!abs || !fs.existsSync(abs)) continue;
        const buffer = fs.readFileSync(abs);
        const { uploadUrl, mediaId } = await publoraService.getUploadUrl({ fileName: path.basename(m.filename), contentType: m.mime, type: m.type === 'video' ? 'video' : 'image', postGroupId: created.postGroupId });
        await publoraService.uploadToS3(uploadUrl, buffer, m.mime);
        await publoraService.completeMedia(mediaId);
      }
      if (publishNow) {
        await publoraService.updatePost(created.postGroupId, { status: 'scheduled', publishNow: true });
        status = 'scheduled';
      } else {
        await publoraService.updatePost(created.postGroupId, { status: 'scheduled', scheduledTime });
        status = 'scheduled';
      }
      try {
        const st = await publoraService.getPost(created.postGroupId);
        if (st.status === 'published') { status = 'published'; publishedUrl = st.publishedUrl; }
      } catch { /* keep scheduled */ }
    }

    const post: PostRecord = {
      id: uuid(),
      title: title || (postPlatforms.includes('youtube') ? youtubeTitle : 'Untitled'),
      content,
      hashtags: hashtags || [],
      platforms: postPlatforms,
      accountIds: accounts,
      mediaIds: mediaRecs.map((m) => m.id),
      mediaUrls: mediaRecs.map((m) => m.url),
      format: format || 'image',
      status,
      publoraPostGroupId,
      publishedUrl,
      scheduledTime: doSchedule ? scheduledTime : undefined,
      privacy: postPlatforms.includes('youtube') ? (privacy || 'public') : undefined,
      youtubeTitle: postPlatforms.includes('youtube') ? youtubeTitle : undefined,
      youtubeDescription: postPlatforms.includes('youtube') ? youtubeDescription : undefined,
      youtubeTags: postPlatforms.includes('youtube') ? youtubeTags : undefined,
      thumbnailUrl: mediaRecs[0]?.url,
      retryCount: 0,
      createdAt: now,
      updatedAt: now,
    };
    db.insert('posts', post);
    ok(res, { post });
  } catch (err) {
    fail(res, 500, (err as Error).message);
  }
});

api.patch('/posts/:id', async (req, res) => {
  try {
    const post = db.find('posts', req.params.id);
    if (!post) return fail(res, 404, 'Post not found');
    const { content, hashtags, scheduledTime, status, youtubeTitle, youtubeDescription, youtubeTags, privacy, title } = req.body || {};
    const patch: Record<string, unknown> = { ...req.body };
    delete patch.id;
    if (post.publoraPostGroupId && (scheduledTime || status)) {
      const ps: Record<string, unknown> = {};
      if (post.platforms.includes('youtube')) {
        ps.youtube = { title: youtubeTitle || post.youtubeTitle, privacy: privacy || post.privacy, tags: youtubeTags || post.youtubeTags };
      }
      await publoraService.updatePost(post.publoraPostGroupId, { status: status || 'scheduled', scheduledTime, platformSettings: ps });
    }
    ok(res, { post: db.update('posts', post.id, patch) });
  } catch (err) {
    fail(res, 500, (err as Error).message);
  }
});

api.delete('/posts/:id', async (req, res) => {
  try {
    const post = db.find('posts', req.params.id);
    if (!post) return fail(res, 404, 'Post not found');
    if (post.publoraPostGroupId && (post.status === 'scheduled' || post.status === 'draft')) {
      try { await publoraService.deletePost(post.publoraPostGroupId); } catch { /* local delete proceeds */ }
    }
    db.remove('posts', post.id);
    ok(res, { removed: true });
  } catch (err) {
    fail(res, 500, (err as Error).message);
  }
});

api.post('/posts/:id/retry', async (req, res) => {
  try {
    const post = await automationService.retryPost(req.params.id);
    ok(res, { post });
  } catch (err) {
    fail(res, 500, (err as Error).message);
  }
});

/** Calendar view: posts scheduled within a date range. */
api.get('/posts/calendar/range', (req, res) => {
  const start = req.query.start as string;
  const end = req.query.end as string;
  const posts = db.filter('posts', (p) => {
    const t = p.scheduledTime;
    if (!t) return false;
    const d = new Date(t).getTime();
    if (start && d < new Date(start).getTime()) return false;
    if (end && d > new Date(end).getTime()) return false;
    return true;
  });
  ok(res, { posts: posts.sort((a, b) => (a.scheduledTime! < b.scheduledTime! ? -1 : 1)) });
});

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------
api.get('/settings', async (_req, res) => {
  const ffmpeg = await ffmpegService.checkHealth();
  ok(res, {
    settings: {
      defaultTimezone: config.defaultTimezone,
      allowPublish: config.allowPublish,
      publoraConfigured: publoraService.isConfigured(),
      publoraMock: publoraService.isMock(),
      geminiConfigured: !!config.geminiApiKey,
      ffmpegAvailable: ffmpeg.available,
    },
  });
});

api.post('/settings', (req, res) => {
  const { defaultTimezone, allowPublish } = req.body || {};
  if (defaultTimezone) config.defaultTimezone = defaultTimezone;
  if (typeof allowPublish === 'boolean') config.allowPublish = allowPublish;
  ok(res, { settings: { defaultTimezone: config.defaultTimezone, allowPublish: config.allowPublish } });
});

// Keep the AutoSocial bridge endpoint working (the test suite references it).
// It now transfers media into the local Post Composer as a draft.
api.post('/integration/send', (req, res) => {
  try {
    const { mediaId, title, customCaption, customHashtags } = req.body || {};
    const media = mediaId ? mediaService.get(mediaId) : null;
    const now = new Date().toISOString();
    const post: PostRecord = {
      id: uuid(),
      title: title || 'Imported post',
      content: customCaption || '',
      hashtags: customHashtags || [],
      platforms: [],
      accountIds: [],
      mediaIds: media ? [media.id] : [],
      mediaUrls: media ? [media.url] : [],
      format: media?.type === 'video' ? 'reel' : 'image',
      status: 'draft',
      retryCount: 0,
      createdAt: now,
      updatedAt: now,
    };
    db.insert('posts', post);
    ok(res, { success: true, post });
  } catch (err) {
    fail(res, 500, (err as Error).message);
  }
});
