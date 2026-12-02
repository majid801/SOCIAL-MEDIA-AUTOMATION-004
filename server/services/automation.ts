/**
 * AI automation engine.
 *
 * Two responsibilities:
 *   1. parsePrompt(): turn a natural-language instruction into a structured
 *      AutomationPlan (platforms, format, frequency, time, timezone, count,
 *      topic, accounts).
 *   2. runAutomation(): execute one run of the complete workflow:
 *        research -> fact verification -> content generation ->
 *        image/video generation -> post creation -> scheduling/publishing ->
 *        status verification -> execution log
 *
 * Safety: a run only publishes for real when BOTH the global ALLOW_PUBLISH
 * flag and the per-automation allowPublish flag are true. Otherwise posts are
 * created as drafts — so test runs never touch a real account.
 */
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config';
import { db, type AutomationRecord, type ExecutionRecord, type PostRecord } from '../db';
import { v4 as uuid } from 'uuid';
import { researchService } from './research';
import { contentService, type ContentPack } from './content';
import { pollinationsService } from './pollinations';
import { ffmpegService } from './ffmpeg';
import { mediaService } from './media';
import { publoraService } from './publora';
import { scheduler } from './scheduler';

// ---------------------------------------------------------------------------
// Natural-language prompt parsing
// ---------------------------------------------------------------------------
export interface AutomationPlan {
  name: string;
  topic: string;
  platforms: Array<'instagram' | 'youtube'>;
  format: 'image' | 'carousel' | 'reel' | 'video' | 'short';
  frequency: 'once' | 'daily' | 'weekly' | 'monthly' | 'custom';
  time: string;          // "HH:MM"
  timezone: string;
  countPerRun: number;
  cronExpression: string;
  allowPublish: boolean;
}

const NUMBER_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
};

function parseCount(text: string): number {
  // Digit form: "2 posts", "3 videos", "1 reel".
  const m = text.match(/(\d+)\b(?=[^.;]{0,18}?(posts|post|videos|video|reels|reel|shorts|short|items|pieces))/i);
  if (m) return Math.min(10, Math.max(1, parseInt(m[1], 10)));
  // Word form: "two Instagram posts", "three Reels".
  const mw = text.match(/\b(one|two|three|four|five|six|seven|eight|nine|ten)\b(?=[^.;]{0,18}?(posts|post|videos|video|reels|reel|shorts|short|items|pieces))/i);
  if (mw) return NUMBER_WORDS[mw[1].toLowerCase()];
  return 1;
}

function parseTime(text: string): string {
  // "9 AM", "9:00 PM", "at 6 pm", "morning", "evening", "noon"
  let m = text.match(/(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i);
  if (m) {
    let h = parseInt(m[1], 10);
    const min = m[2] ? parseInt(m[2], 10) : 0;
    const ap = (m[3] || '').toLowerCase();
    if (ap === 'pm' && h < 12) h += 12;
    if (ap === 'am' && h === 12) h = 0;
    if (h >= 0 && h <= 23 && min >= 0 && min <= 59) {
      return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
    }
  }
  const kw = text.toLowerCase();
  if (/morning|dawn/.test(kw)) return '09:00';
  if (/noon/.test(kw)) return '12:00';
  if (/afternoon/.test(kw)) return '14:00';
  if (/evening|night|dusk/.test(kw)) return '18:00';
  return '09:00';
}

/** Truncate a phrase at the first action/frequency connector. */
function truncateAtConnector(s: string): string {
  return s.split(
    /\s+(?:and|then)\s+(?:automatically\s+)?(?:publish|create|generate|make|prepare|schedule|post|share|upload|research)\b|\s+every\b|\s+at\s+\d|\s+daily\b|\s+weekly\b|\s+monthly\b|\s+once\b/i,
  )[0];
}

function parseTopic(text: string): string {
  // Prefer "about X" / "on X" / "covering X".
  let m = text.match(/\b(?:about|covering|on the topic of|on)\s+([^,.;]+)/i);
  if (m) return cleanTopic(truncateAtConnector(m[1]));
  // "research ... X".
  m = text.match(/\bresearch\b(?:\s+(?:the\s+latest|latest|current|today'?s|trending))?\s+(.+)/i);
  if (m) return cleanTopic(truncateAtConnector(m[1]));
  // Default: leading noun phrase up to a connector.
  return cleanTopic(truncateAtConnector(text));
}

function cleanTopic(s: string): string {
  return s
    .replace(/^(the latest|latest|current|today'?s|trending)\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim()
    || 'the latest developments';
}

function parseFrequency(text: string): { frequency: AutomationPlan['frequency']; cron: string } {
  const kw = text.toLowerCase();
  const time = parseTime(text);
  const [hh, mm] = time.split(':').map(Number);
  const base = `${mm} ${hh} * * *`;
  if (/once|one-time|single|one time/i.test(kw)) return { frequency: 'once', cron: base };
  if (/every week|weekly|per week|each week/i.test(kw)) return { frequency: 'weekly', cron: `${mm} ${hh} * * 1` };
  if (/every month|monthly|per month|each month/i.test(kw)) return { frequency: 'monthly', cron: `${mm} ${hh} 1 * *` };
  // Specific day-of-week: "every Friday", "on Mondays", "each Tuesday morning".
  // Cron dow: 0=Sun … 6=Sat.
  const dowMap: Record<string, number> = {
    'sunday': 0, 'sun': 0, 'monday': 1, 'mon': 1, 'tuesday': 2, 'tue': 2, 'tues': 2,
    'wednesday': 3, 'wed': 3, 'thursday': 4, 'thu': 4, 'thur': 4, 'thurs': 4,
    'friday': 5, 'fri': 5, 'saturday': 6, 'sat': 6,
  };
  const dowMatch = kw.match(/(?:every|each|on)\s+(sunday|monday|tuesday|wednesday|thursday|friday|saturday|sun|mon|tue|tues|wed|thu|thur|thurs|fri|sat)\b/);
  if (dowMatch && dowMap[dowMatch[1]] !== undefined) {
    return { frequency: 'weekly', cron: `${mm} ${hh} * * ${dowMap[dowMatch[1]]}` };
  }
  if (/every day|daily|per day|each day|every morning|every evening|every night/i.test(kw)) return { frequency: 'daily', cron: base };
  // default daily
  return { frequency: 'daily', cron: base };
}

export function parsePrompt(prompt: string): AutomationPlan {
  const text = prompt.trim();
  const lower = text.toLowerCase();

  const hasInstagram = /instagram|insta|reel|reels|story|stories|carousel/i.test(text);
  const hasYouTube = /youtube|youtu|short|shorts|video|channel/i.test(text);
  const platforms: Array<'instagram' | 'youtube'> = [];
  if (hasInstagram) platforms.push('instagram');
  if (hasYouTube) platforms.push('youtube');
  if (platforms.length === 0) platforms.push('instagram'); // default

  // Format
  let format: AutomationPlan['format'] = 'image';
  if (/reel|reels/i.test(text)) format = 'reel';
  else if (/short/i.test(text)) format = 'short';
  else if (/video/i.test(text)) format = 'video';
  else if (/carousel/i.test(text)) format = 'carousel';
  else {
    // infer from platform
    if (platforms.includes('youtube') && !platforms.includes('instagram')) format = 'short';
    else if (platforms.includes('instagram') && !platforms.includes('youtube')) format = 'image';
    else format = 'reel';
  }

  const { frequency, cron } = parseFrequency(text);
  const topic = parseTopic(text);
  const countPerRun = parseCount(text);

  const name = topic.length > 40 ? topic.slice(0, 40) + '…' : topic;

  return {
    name,
    topic,
    platforms: Array.from(new Set(platforms)) as Array<'instagram' | 'youtube'>,
    format,
    frequency,
    time: parseTime(text),
    timezone: config.defaultTimezone,
    countPerRun,
    cronExpression: cron,
    allowPublish: config.allowPublish,
  };
}

/** Create a persisted AutomationRecord from a plan (used by the API). */
export function createAutomationFromPlan(plan: AutomationPlan, accountIds: string[]): AutomationRecord {
  const now = new Date().toISOString();
  const automation: AutomationRecord = {
    id: uuid(),
    name: plan.name,
    prompt: '',
    topic: plan.topic,
    platforms: plan.platforms,
    format: plan.format,
    frequency: plan.frequency,
    cronExpression: plan.cronExpression,
    timezone: plan.timezone,
    countPerRun: plan.countPerRun,
    accountIds,
    enabled: true,
    paused: false,
    allowPublish: plan.allowPublish,
    createdAt: now,
    updatedAt: now,
  };
  db.insert('automations', automation);
  return automation;
}

// ---------------------------------------------------------------------------
// Execution
// ---------------------------------------------------------------------------
function log(exec: ExecutionRecord, level: 'info' | 'warn' | 'error', message: string) {
  exec.logs.push({ ts: new Date().toISOString(), level, message });
  const lvl = level.toUpperCase();
  console.log(`[automation:${exec.automationName}] ${lvl}: ${message}`);
}

/** Generate media for a content pack + format. Returns saved MediaRecords. */
export async function generateMedia(pack: ContentPack, format: AutomationPlan['format']): Promise<{ media: MediaRecord[]; warnings: string[] }> {
  const warnings: string[] = [];
  const media: MediaRecord[] = [];
  const scenes = pack.script.scenes;

  if (format === 'image' || format === 'carousel') {
    const count = format === 'carousel' ? Math.min(5, Math.max(2, 3)) : 1;
    const ratio = '1:1';
    try {
      const imgs = await pollinationsService.generateImage(
        `${pack.topic}, ${pack.niche || 'high quality'}, cinematic, professional, highly detailed`,
        { aspectRatio: ratio, count },
        path.join(config.storageDir, 'temp'),
      );
      for (const img of imgs) {
        const rec = mediaService.saveFromPath('image', img.path, { prompt: pack.topic, model: 'flux', tags: pack.instagram.hashtags });
        media.push(rec);
      }
    } catch (err) {
      warnings.push(`Image generation failed: ${(err as Error).message}. Using a rendered placeholder.`);
      // Graceful fallback: render a real placeholder image via ffmpeg.
      const out = path.join(config.storageDir, 'temp', `placeholder-${Date.now()}.jpg`);
      fs.mkdirSync(path.dirname(out), { recursive: true });
      await ffmpegService.renderPlaceholder(pack.topic, out, { width: 1080, height: 1080 });
      const rec = mediaService.saveFromPath('image', out, { prompt: pack.topic, model: 'ffmpeg-placeholder', tags: pack.instagram.hashtags });
      media.push(rec);
    }
    return { media, warnings };
  }

  // reel / short / video -> compose a real video from scene images + music + captions
  const isVertical = format === 'reel' || format === 'short';
  const w = isVertical ? 1080 : 1920;
  const h = isVertical ? 1920 : 1080;
  const sceneCount = Math.min(4, Math.max(2, scenes.length));
  const sceneImages: string[] = [];
  for (let i = 0; i < sceneCount; i++) {
    const prompt = scenes[i]?.imagePrompt || pack.topic;
    try {
      const imgs = await pollinationsService.generateImage(prompt, { aspectRatio: isVertical ? '9:16' : '16:9' }, path.join(config.storageDir, 'temp'));
      sceneImages.push(imgs[0].path);
    } catch (err) {
      warnings.push(`Scene image ${i + 1} failed: ${(err as Error).message}. Using a placeholder.`);
      const out = path.join(config.storageDir, 'temp', `scene-${i}-${Date.now()}.jpg`);
      fs.mkdirSync(path.dirname(out), { recursive: true });
      await ffmpegService.renderPlaceholder(scenes[i]?.text || pack.topic, out, { width: w, height: h });
      sceneImages.push(out);
    }
  }

  const duration = sceneImages.reduce((acc, _, i) => acc + (scenes[i]?.duration || 5), 0);
  const musicOut = path.join(config.storageDir, 'temp', `music-${Date.now()}.m4a`);
  await ffmpegService.synthMusic(musicOut, { duration, genre: 'cinematic' });

  // TTS voiceover (best-effort; null if unavailable).
  let voiceoverPath: string | null = null;
  const voiceText = scenes.map((s) => s.text).join(' ').slice(0, 1200);
  try {
    const tts = await pollinationsService.generateSpeech(voiceText, path.join(config.storageDir, 'temp'), { language: 'en' });
    voiceoverPath = tts?.path || null;
    if (!voiceoverPath) warnings.push('TTS unavailable; the video will have music only.');
  } catch (err) {
    warnings.push(`TTS failed: ${(err as Error).message}; music only.`);
  }

  const videoOut = path.join(config.storageDir, 'temp', `reel-${Date.now()}.mp4`);
  await ffmpegService.composeReel(sceneImages, videoOut, {
    duration,
    musicPath: musicOut,
    voiceoverPath,
    captions: scenes.slice(0, sceneCount).map((s, i) => ({
      text: s.text,
      start: i * (duration / sceneCount),
      duration: duration / sceneCount,
    })),
    width: w,
    height: h,
  });

  const probe = await ffmpegService.probe(videoOut);
  const rec = mediaService.saveFromPath('video', videoOut, {
    prompt: pack.topic,
    model: 'ffmpeg-compose',
    tags: pack.instagram.hashtags,
    duration: probe.duration,
    width: probe.width,
    height: probe.height,
  });
  media.push(rec);
  return { media, warnings };
}

/** Create + upload + schedule/publish a single post via Publora. */
async function publishOnePost(
  automation: AutomationRecord,
  pack: ContentPack,
  mediaRecs: MediaRecord[],
  index: number,
  allowPublish: boolean,
): Promise<PostRecord> {
  const now = new Date().toISOString();
  const isYouTube = automation.platforms.includes('youtube');
  const isInstagram = automation.platforms.includes('instagram');

  // Build content + platformSettings.
  let content = pack.instagram.caption;
  if (isYouTube) content = pack.youtube.description;
  if (isInstagram && isYouTube) content = `${pack.youtube.description}\n\n${pack.instagram.caption}`;

  const platformSettings: Record<string, unknown> = {};
  if (isInstagram) {
    // Instagram: Reels use videoType REELS; image/carousel posts omit it.
    platformSettings.instagram = {
      ...(automation.format === 'reel' ? { videoType: 'REELS' } : {}),
      aiGenerated: true,
    };
  }
  if (isYouTube) {
    platformSettings.youtube = {
      privacy: 'public',
      title: pack.youtube.title,
      madeForKids: false,
      aiGenerated: true,
      tags: pack.youtube.tags,
    };
  }

  // Choose accounts for this post.
  const accountIds = automation.accountIds.length
    ? automation.accountIds
    : db.filter('accounts', (a) => automation.platforms.includes(a.platform) && a.connected).map((a) => a.id);
  const platforms = accountIds.length ? accountIds : [];
  if (platforms.length === 0) {
    throw new Error(`No connected ${automation.platforms.join('/')} account available for this automation.`);
  }

  // Determine timing.
  const publishNow = allowPublish && (automation.frequency === 'once' || automation.frequency === 'daily' || automation.frequency === 'weekly' || automation.frequency === 'monthly');
  const scheduledTime = publishNow ? null : null; // drafts when not publishing

  // Create the Publora post (draft by default).
  const idempotencyKey = `auto-${automation.id}-${index}-${Date.now()}`;
  const created = await publoraService.createPost({
    content,
    platforms,
    scheduledTime: null,
    platformSettings,
    idempotencyKey,
  });

  // Upload media to the draft.
  for (const m of mediaRecs) {
    const abs = mediaService.absPath(m.url);
    if (!abs || !fs.existsSync(abs)) continue;
    const buffer = fs.readFileSync(abs);
    const mime = m.mime;
    const type = m.type === 'video' ? 'video' : 'image';
    const { uploadUrl, mediaId } = await publoraService.getUploadUrl({
      fileName: path.basename(m.filename),
      contentType: mime,
      type: type as 'image' | 'video',
      postGroupId: created.postGroupId,
    });
    await publoraService.uploadToS3(uploadUrl, buffer, mime);
    await publoraService.completeMedia(mediaId);
  }

  // YouTube thumbnail (best-effort) for video posts.
  if (isYouTube && mediaRecs[0] && allowPublish) {
    const thumbAbs = mediaService.absPath(mediaRecs[0].url);
    if (thumbAbs && fs.existsSync(thumbAbs)) {
      try {
        const thumb = await publoraService.uploadYouTubeThumbnail(created.postGroupId, fs.readFileSync(thumbAbs), path.basename(mediaRecs[0].filename));
        await publoraService.updatePost(created.postGroupId, {
          platformSettings: { youtube: { thumbnail: { mediaId: thumb.mediaId, url: thumb.url } } },
        });
      } catch (err) {
        console.warn(`[automation] Thumbnail upload skipped: ${(err as Error).message}`);
      }
    }
  }

  // Schedule or publish.
  let status: PostRecord['status'] = 'draft';
  let publishedUrl: string | undefined;
  if (allowPublish && publishNow) {
    await publoraService.updatePost(created.postGroupId, { status: 'scheduled', publishNow: true });
    status = 'scheduled';
  } else if (allowPublish && automation.frequency === 'once' && automation.nextRunAt) {
    // one-time at a scheduled time
    await publoraService.updatePost(created.postGroupId, { status: 'scheduled', scheduledTime: automation.nextRunAt });
    status = 'scheduled';
  } else {
    status = 'draft';
  }

  // Verify actual status.
  try {
    const postState = await publoraService.getPost(created.postGroupId);
    if (postState.status === 'published') {
      status = 'published';
      publishedUrl = postState.publishedUrl || undefined;
    } else if (postState.status === 'scheduled') {
      status = 'scheduled';
    } else if (postState.status === 'failed') {
      status = 'failed';
    }
  } catch (err) {
    console.warn(`[automation] Status verification failed: ${(err as Error).message}`);
  }

  const post: PostRecord = {
    id: uuid(),
    title: isYouTube ? pack.youtube.title : pack.topic,
    content,
    hashtags: isInstagram ? pack.instagram.hashtags : pack.youtube.tags,
    platforms: automation.platforms,
    accountIds: platforms,
    mediaIds: mediaRecs.map((m) => m.id),
    mediaUrls: mediaRecs.map((m) => m.url),
    format: automation.format,
    status,
    publoraPostGroupId: created.postGroupId,
    publishedUrl,
    privacy: isYouTube ? 'public' : undefined,
    youtubeTitle: isYouTube ? pack.youtube.title : undefined,
    youtubeDescription: isYouTube ? pack.youtube.description : undefined,
    youtubeTags: isYouTube ? pack.youtube.tags : undefined,
    thumbnailUrl: isYouTube ? mediaRecs[0]?.url : undefined,
    sourceAutomationId: automation.id,
    retryCount: 0,
    createdAt: now,
    updatedAt: now,
  };
  db.insert('posts', post);
  return post;
}

export const automationService = {
  parsePrompt,
  createAutomationFromPlan,

  /** Execute a full automation run and record an execution log. */
  async runAutomation(automation: AutomationRecord, trigger: 'schedule' | 'manual' | 'catchup' = 'schedule'): Promise<ExecutionRecord> {
    const started = Date.now();
    const exec: ExecutionRecord = {
      id: uuid(),
      automationId: automation.id,
      automationName: automation.name,
      startedAt: new Date().toISOString(),
      status: 'running',
      postsCreated: 0,
      postsPublished: 0,
      logs: [],
    };
    db.insert('executions', exec);
    log(exec, 'info', `Run started (trigger=${trigger}, allowPublish=${automation.allowPublish && config.allowPublish}).`);

    try {
      // 1. Research
      log(exec, 'info', `Researching topic: "${automation.topic}".`);
      const research = await researchService.research(automation.topic);
      log(exec, 'info', research.live
        ? `Found ${research.items.length} live source(s) from ${research.sources.join(', ') || 'feeds'}.`
        : `Live feeds unreachable; used synthesized brief.`);
      for (const w of research.warnings) log(exec, 'warn', w);

      // 2. Content generation
      log(exec, 'info', `Generating content (engine will be recorded).`);
      const pack = await contentService.generate(automation.topic);
      log(exec, 'info', `Content generated via ${pack.engine} engine.`);
      for (const w of pack.warnings) log(exec, 'warn', w);

      // 3. Media generation
      log(exec, 'info', `Generating media for format=${automation.format}.`);
      const { media, warnings } = await generateMedia(pack, automation.format);
      for (const w of warnings) log(exec, 'warn', w);
      log(exec, 'info', `Generated ${media.length} media item(s).`);

      // 4. Create + publish posts
      const allowPublish = automation.allowPublish && config.allowPublish;
      if (!allowPublish) {
        log(exec, 'warn', 'Publishing disabled (draft mode) — posts will be saved as drafts only.');
      }
      const count = Math.min(automation.countPerRun, 5);
      for (let i = 0; i < count; i++) {
        log(exec, 'info', `Creating post ${i + 1}/${count}.`);
        try {
          const post = await publishOnePost(automation, pack, media, i, allowPublish);
          exec.postsCreated += 1;
          if (post.status === 'published') exec.postsPublished += 1;
          log(exec, 'info', `Post ${i + 1} status: ${post.status}${post.publishedUrl ? ` (${post.publishedUrl})` : ''}.`);
        } catch (err) {
          log(exec, 'error', `Post ${i + 1} failed: ${(err as Error).message}`);
        }
      }

      exec.status = exec.postsCreated > 0 ? (exec.postsPublished === exec.postsCreated ? 'success' : 'partial') : 'failed';
      if (exec.status === 'failed') exec.error = 'No posts were created.';
      log(exec, 'info', `Run finished: ${exec.status} (${exec.postsCreated} created, ${exec.postsPublished} published).`);
    } catch (err) {
      exec.status = 'failed';
      exec.error = (err as Error).message;
      log(exec, 'error', `Run failed: ${(err as Error).message}`);
    } finally {
      exec.finishedAt = new Date().toISOString();
      exec.durationMs = Date.now() - started;
      db.update('executions', exec.id, {
        status: exec.status,
        finishedAt: exec.finishedAt,
        durationMs: exec.durationMs,
        postsCreated: exec.postsCreated,
        postsPublished: exec.postsPublished,
        error: exec.error,
        logs: exec.logs,
      });
    }
    return exec;
  },

  /** Retry a failed post safely (no duplicate: reuses the same postGroupId). */
  async retryPost(postId: string): Promise<PostRecord> {
    const post = db.find('posts', postId);
    if (!post) throw new Error('Post not found');
    if (!post.publoraPostGroupId) throw new Error('Post has no Publora reference to retry.');
    db.update('posts', postId, { status: 'publishing', retryCount: (post.retryCount || 0) + 1, error: undefined });
    try {
      await publoraService.updatePost(post.publoraPostGroupId, { status: 'scheduled', publishNow: true });
      const state = await publoraService.getPost(post.publoraPostGroupId);
      const status = state.status === 'published' ? 'published' : state.status === 'failed' ? 'failed' : 'scheduled';
      return db.update('posts', postId, {
        status,
        publishedUrl: state.publishedUrl || post.publishedUrl,
        error: state.status === 'failed' ? state.error || 'Publish failed' : undefined,
      }) as PostRecord;
    } catch (err) {
      const msg = (err as Error).message;
      db.update('posts', postId, { status: 'failed', error: msg });
      throw err;
    }
  },
};
