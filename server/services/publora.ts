/**
 * Publora API client — the real Instagram + YouTube publishing integration.
 *
 * Verified against the official docs (https://docs.publora.com):
 *   GET  /platform-connections             list connected accounts
 *   POST /test-connection/:platformId      live connection check
 *   POST /create-post                      create/schedule a post (draft if no time)
 *   POST /get-upload-url                   presigned S3 upload URL for a draft
 *   PUT  {uploadUrl}                      upload media bytes to S3
 *   POST /complete-media/:mediaId         finalise an upload (optional)
 *   PUT  /update-post/:postGroupId        patch content/targets/timing/settings
 *   GET  /get-post/:postGroupId           post status + result URL
 *   GET  /post-logs/:postGroupId          publish attempt history
 *   DELETE /delete-post/:postGroupId      cancel a scheduled post
 *   POST /upload-youtube-thumbnail        custom YouTube thumbnail (multipart)
 *
 * Auth: header `x-publora-key`. The key stays on the server — never the client.
 *
 * Mock mode (PUBLORA_MOCK=true): all endpoints are simulated in-memory so the
 * complete research → generate → schedule → publish → status pipeline can be
 * exercised end-to-end WITHOUT a real key or connected accounts, and without
 * ever publishing to a real account. Mock posts transition draft → scheduled →
 * published and return synthetic permalinks.
 */
import { config } from '../config';
import type { AccountRecord } from '../db';
import { v4 as uuid } from 'uuid';

export interface PubloraConnection {
  platformId: string;
  username?: string | null;
  displayName?: string | null;
  profileImageUrl?: string | null;
  profileUrl?: string | null;
  connectionStatus?: string;
  tokenStatus?: string;
  lastSuccessfulPost?: string | null;
  lastError?: { message?: string; occurredAt?: string } | null;
}

export interface CreatePostParams {
  content: string;
  platforms: string[];
  scheduledTime?: string | null;
  publishNow?: boolean;
  platformSettings?: Record<string, unknown>;
  idempotencyKey?: string;
}

export interface CreatePostResult {
  postGroupId: string;
  scheduledTime: string | null;
  warnings?: Array<{ code: string; message: string }>;
}

export interface GetPostResult {
  postGroupId: string;
  status: 'draft' | 'scheduled' | 'publishing' | 'published' | 'failed' | 'partial';
  scheduledTime?: string | null;
  publishedUrl?: string | null;
  platformPosts?: Array<{ platform: string; status: string; url?: string | null; error?: string | null }>;
  error?: string | null;
}

function headers(json = false): Record<string, string> {
  const h: Record<string, string> = { 'x-publora-key': config.publoraApiKey };
  if (json) h['Content-Type'] = 'application/json';
  return h;
}

// ---------------------------------------------------------------------------
// Mock state (only used when PUBLORA_MOCK is on)
// ---------------------------------------------------------------------------
interface MockPost {
  postGroupId: string;
  content: string;
  platforms: string[];
  scheduledTime: string | null;
  status: GetPostResult['status'];
  platformSettings: Record<string, unknown>;
  mediaCount: number;
  thumbnail?: { mediaId: string; url: string } | null;
  publishedUrl?: string | null;
  createdAt: number;
}
const mockPosts = new Map<string, MockPost>();
const mockUploads = new Map<string, { postGroupId: string; mediaId: string }>();

function mockConnections(): PubloraConnection[] {
  return [
    {
      platformId: 'instagram-17841400123456789',
      username: '@ai.media.studio',
      displayName: 'AI Media Studio',
      profileImageUrl: 'https://api.publora.com/mock/ig-avatar.jpg',
      profileUrl: 'https://instagram.com/ai.media.studio',
      connectionStatus: 'active',
      tokenStatus: 'valid',
      lastSuccessfulPost: new Date(Date.now() - 86400000).toISOString(),
      lastError: null,
    },
    {
      platformId: 'youtube-UCmockchannel001',
      username: 'AI Media Studio',
      displayName: 'AI Media Studio',
      profileImageUrl: 'https://api.publora.com/mock/yt-avatar.jpg',
      profileUrl: 'https://youtube.com/@aimediastudio',
      connectionStatus: 'active',
      tokenStatus: 'valid',
      lastSuccessfulPost: new Date(Date.now() - 172800000).toISOString(),
      lastError: null,
    },
  ];
}

function platformOf(platformId: string): 'instagram' | 'youtube' | null {
  if (platformId.startsWith('instagram-')) return 'instagram';
  if (platformId.startsWith('youtube-')) return 'youtube';
  return null;
}

export const publoraService = {
  isConfigured(): boolean {
    return config.publoraMock || !!config.publoraApiKey;
  },
  isMock(): boolean {
    return config.publoraMock;
  },

  // ---- connection discovery -------------------------------------------------
  async listConnections(): Promise<PubloraConnection[]> {
    if (config.publoraMock) return mockConnections();
    if (!config.publoraApiKey) throw new Error('PUBLORA_API_KEY is not configured');
    const res = await fetch(`${config.publoraBaseUrl}/platform-connections`, { headers: headers() });
    if (!res.ok) throw new Error(`Publora platform-connections failed (${res.status}): ${await res.text().catch(() => '')}`);
    const data = await res.json();
    return (data.connections || []) as PubloraConnection[];
  },

  /** Discover + persist real Instagram/YouTube accounts into the local DB. */
  async discoverAccounts(): Promise<AccountRecord[]> {
    const conns = await this.listConnections();
    const now = new Date().toISOString();
    const records: AccountRecord[] = [];
    for (const c of conns) {
      const platform = platformOf(c.platformId);
      if (!platform) continue; // only Instagram + YouTube
      const record: AccountRecord = {
        id: c.platformId,
        platform,
        platformId: c.platformId,
        name: c.displayName || c.username || c.platformId,
        username: c.username || '',
        avatar: c.profileImageUrl || undefined,
        handle: c.profileUrl || undefined,
        connected: c.connectionStatus === 'active',
        health: c.connectionStatus === 'active' ? 'connected' : 'disconnected',
        raw: c,
        updatedAt: now,
      };
      records.push(record);
    }
    // Persist: replace the accounts collection with the freshly discovered set.
    const { db } = await import('../db');
    db.raw().accounts = records;
    db.persist();
    return records;
  },

  async testConnection(platformId: string): Promise<{ ok: boolean; status: string }> {
    if (config.publoraMock) {
      return { ok: true, status: 'active' };
    }
    if (!config.publoraApiKey) throw new Error('PUBLORA_API_KEY is not configured');
    const res = await fetch(`${config.publoraBaseUrl}/test-connection/${encodeURIComponent(platformId)}`, {
      method: 'POST',
      headers: headers(),
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok && data.success !== false, status: String(data.connectionStatus || data.status || (res.ok ? 'active' : 'error')) };
  },

  // ---- post lifecycle -------------------------------------------------------
  async createPost(params: CreatePostParams): Promise<CreatePostResult> {
    if (config.publoraMock) {
      const postGroupId = `mock-${uuid()}`;
      const post: MockPost = {
        postGroupId,
        content: params.content,
        platforms: params.platforms,
        scheduledTime: params.scheduledTime || null,
        status: params.scheduledTime || params.publishNow ? 'scheduled' : 'draft',
        platformSettings: params.platformSettings || {},
        mediaCount: 0,
        createdAt: Date.now(),
      };
      mockPosts.set(postGroupId, post);
      return { postGroupId, scheduledTime: post.scheduledTime };
    }
    if (!config.publoraApiKey) throw new Error('PUBLORA_API_KEY is not configured');
    const body: Record<string, unknown> = {
      content: params.content,
      platforms: params.platforms,
    };
    if (params.scheduledTime) body.scheduledTime = params.scheduledTime;
    if (params.publishNow) body.publishNow = true;
    if (params.platformSettings) body.platformSettings = params.platformSettings;
    const res = await fetch(`${config.publoraBaseUrl}/create-post`, {
      method: 'POST',
      headers: { ...headers(true), ...(params.idempotencyKey ? { 'Idempotency-Key': params.idempotencyKey } : {}) },
      body: JSON.stringify(body),
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`Publora create-post failed (${res.status}): ${text}`);
    const data = JSON.parse(text);
    return {
      postGroupId: data.postGroupId,
      scheduledTime: data.scheduledTime ?? null,
      warnings: data.warnings,
    };
  },

  async getUploadUrl(opts: { fileName: string; contentType: string; type: 'image' | 'video'; postGroupId: string }): Promise<{ uploadUrl: string; fileUrl?: string; mediaId: string }> {
    if (config.publoraMock) {
      const mediaId = uuid();
      mockUploads.set(mediaId, { postGroupId: opts.postGroupId, mediaId });
      const post = mockPosts.get(opts.postGroupId);
      if (post) post.mediaCount += 1;
      return { uploadUrl: `mock-s3://${mediaId}`, fileUrl: `https://media.publora.com/mock/${mediaId}`, mediaId };
    }
    if (!config.publoraApiKey) throw new Error('PUBLORA_API_KEY is not configured');
    const res = await fetch(`${config.publoraBaseUrl}/get-upload-url`, {
      method: 'POST',
      headers: headers(true),
      body: JSON.stringify({
        fileName: opts.fileName,
        contentType: opts.contentType,
        type: opts.type,
        postGroupId: opts.postGroupId,
      }),
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`Publora get-upload-url failed (${res.status}): ${text}`);
    const data = JSON.parse(text);
    return { uploadUrl: data.uploadUrl, fileUrl: data.fileUrl, mediaId: data.mediaId };
  },

  /** Upload media bytes to the presigned S3 URL. No-op in mock mode. */
  async uploadToS3(uploadUrl: string, buffer: Buffer, contentType: string): Promise<void> {
    if (config.publoraMock) return; // mock has no real S3
    const res = await fetch(uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': contentType },
      body: new Uint8Array(buffer),
    });
    if (!res.ok) throw new Error(`Media upload to S3 failed (${res.status})`);
  },

  async completeMedia(mediaId: string): Promise<void> {
    if (config.publoraMock) return;
    if (!config.publoraApiKey) return;
    await fetch(`${config.publoraBaseUrl}/complete-media/${encodeURIComponent(mediaId)}`, {
      method: 'POST',
      headers: headers(),
    });
  },

  async updatePost(postGroupId: string, patch: Record<string, unknown>): Promise<void> {
    if (config.publoraMock) {
      const post = mockPosts.get(postGroupId);
      if (!post) throw new Error(`Mock post not found: ${postGroupId}`);
      if (typeof patch.scheduledTime === 'string') post.scheduledTime = patch.scheduledTime;
      if (typeof patch.status === 'string') post.status = patch.status as MockPost['status'];
      if (typeof patch.publishNow === 'boolean' && patch.publishNow) {
        post.status = 'scheduled';
        post.publishedUrl = this.mockPublishedUrl(post);
      }
      if (patch.platformSettings && typeof patch.platformSettings === 'object') {
        post.platformSettings = { ...post.platformSettings, ...(patch.platformSettings as object) };
      }
      return;
    }
    if (!config.publoraApiKey) throw new Error('PUBLORA_API_KEY is not configured');
    const res = await fetch(`${config.publoraBaseUrl}/update-post/${encodeURIComponent(postGroupId)}`, {
      method: 'PUT',
      headers: headers(true),
      body: JSON.stringify(patch),
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`Publora update-post failed (${res.status}): ${text}`);
  },

  async getPost(postGroupId: string): Promise<GetPostResult> {
    if (config.publoraMock) {
      const post = mockPosts.get(postGroupId);
      if (!post) throw new Error(`Mock post not found: ${postGroupId}`);
      // Simulate async publication: a scheduled post becomes published shortly
      // after its scheduled time.
      if (post.status === 'scheduled' && post.scheduledTime) {
        if (new Date(post.scheduledTime).getTime() <= Date.now()) {
          post.status = 'published';
          post.publishedUrl = post.publishedUrl || this.mockPublishedUrl(post);
        }
      }
      if (post.status === 'scheduled' && !post.scheduledTime) {
        // publishNow-style: published immediately
        post.status = 'published';
        post.publishedUrl = post.publishedUrl || this.mockPublishedUrl(post);
      }
      const platformPosts = post.platforms.map((p) => ({
        platform: p.split('-')[0],
        status: post.status,
        url: post.publishedUrl,
        error: null,
      }));
      return {
        postGroupId,
        status: post.status,
        scheduledTime: post.scheduledTime,
        publishedUrl: post.publishedUrl || null,
        platformPosts,
        error: null,
      };
    }
    if (!config.publoraApiKey) throw new Error('PUBLORA_API_KEY is not configured');
    const res = await fetch(`${config.publoraBaseUrl}/get-post/${encodeURIComponent(postGroupId)}`, { headers: headers() });
    const text = await res.text();
    if (!res.ok) throw new Error(`Publora get-post failed (${res.status}): ${text}`);
    const data = JSON.parse(text);
    return {
      postGroupId,
      status: data.status || 'draft',
      scheduledTime: data.scheduledTime ?? null,
      publishedUrl: data.publishedUrl ?? data.url ?? null,
      platformPosts: data.platformPosts || [],
      error: data.error ?? null,
    };
  },

  async getPostLogs(postGroupId: string): Promise<unknown[]> {
    if (config.publoraMock) {
      const post = mockPosts.get(postGroupId);
      return [{ ts: new Date().toISOString(), status: post?.status || 'unknown', message: 'mock attempt' }];
    }
    if (!config.publoraApiKey) return [];
    const res = await fetch(`${config.publoraBaseUrl}/post-logs/${encodeURIComponent(postGroupId)}`, { headers: headers() });
    if (!res.ok) throw new Error(`Publora post-logs failed (${res.status})`);
    return res.json();
  },

  async deletePost(postGroupId: string): Promise<void> {
    if (config.publoraMock) {
      mockPosts.delete(postGroupId);
      return;
    }
    if (!config.publoraApiKey) throw new Error('PUBLORA_API_KEY is not configured');
    const res = await fetch(`${config.publoraBaseUrl}/delete-post/${encodeURIComponent(postGroupId)}`, {
      method: 'DELETE',
      headers: headers(),
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`Publora delete-post failed (${res.status}): ${text}`);
  },

  async uploadYouTubeThumbnail(postGroupId: string, fileBuffer: Buffer, filename: string): Promise<{ mediaId: string; url: string }> {
    if (config.publoraMock) {
      const mediaId = uuid();
      const url = `https://media.publora.com/mock/${mediaId}-thumb.jpg`;
      const post = mockPosts.get(postGroupId);
      if (post) post.thumbnail = { mediaId, url };
      return { mediaId, url };
    }
    if (!config.publoraApiKey) throw new Error('PUBLORA_API_KEY is not configured');
    const form = new FormData();
    form.append('thumbnail', new Blob([new Uint8Array(fileBuffer)], { type: 'image/jpeg' }), filename);
    form.append('postGroupId', postGroupId);
    const res = await fetch(`${config.publoraBaseUrl}/upload-youtube-thumbnail`, {
      method: 'POST',
      headers: headers(),
      body: form,
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`Publora upload-youtube-thumbnail failed (${res.status}): ${text}`);
    const data = JSON.parse(text);
    return { mediaId: data.thumbnail.mediaId, url: data.thumbnail.url };
  },

  mockPublishedUrl(post: MockPost): string {
    const ig = post.platforms.find((p) => p.startsWith('instagram-'));
    const yt = post.platforms.find((p) => p.startsWith('youtube-'));
    if (ig) return `https://instagram.com/p/mock-${post.postGroupId}/`;
    if (yt) return `https://youtu.be/mock-${post.postGroupId}`;
    return `https://publora.com/mock/${post.postGroupId}`;
  },
};
