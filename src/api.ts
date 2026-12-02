/**
 * Thin API client for AI Media Studio.
 *
 * The frontend talks only to the local backend (/api). Secrets (Publora key,
 * LLM keys) live entirely in the backend environment and are never exposed here.
 */

const BASE = '/api';

async function request<T>(path: string, opts: RequestInit = {}): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...opts,
  });
  let data: any = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok || (data && data.success === false)) {
    const message = (data && data.error) || `Request failed (${res.status})`;
    throw new Error(message);
  }
  return data as T;
}

export interface Account {
  id: string;
  platform: 'instagram' | 'youtube';
  handle: string;
  name: string;
  connected: boolean;
  health?: string;
}

export interface MediaItem {
  id: string;
  type: 'image' | 'video' | 'audio';
  filename: string;
  url: string;
  mime: string;
  prompt?: string;
  model?: string;
  width?: number;
  height?: number;
  duration?: number;
  tags?: string[];
  createdAt: string;
}

export interface Post {
  id: string;
  title: string;
  content: string;
  hashtags: string[];
  platforms: string[];
  accountIds: string[];
  mediaIds: string[];
  mediaUrls: string[];
  format: string;
  status: 'draft' | 'scheduled' | 'published' | 'failed';
  publoraPostGroupId?: string;
  publishedUrl?: string;
  scheduledTime?: string;
  privacy?: string;
  youtubeTitle?: string;
  youtubeDescription?: string;
  youtubeTags?: string[];
  thumbnailUrl?: string;
  retryCount: number;
  sourceAutomationId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Automation {
  id: string;
  name: string;
  prompt: string;
  platforms: string[];
  format: string;
  frequency: string;
  time?: string;
  timezone: string;
  count: number;
  topic?: string;
  cron: string;
  accountIds: string[];
  allowPublish: boolean;
  enabled: boolean;
  nextRun?: string | null;
  createdAt: string;
}

export interface Execution {
  id: string;
  automationId: string;
  automationName: string;
  trigger: string;
  status: 'running' | 'success' | 'failed' | 'partial';
  postsCreated: number;
  postsPublished: number;
  error?: string;
  logs: { level: string; message: string; ts: string }[];
  startedAt: string;
  endedAt?: string;
  durationMs?: number;
}

export interface ResearchResult {
  topic: string;
  brief: string;
  points: string[];
  sources: { title: string; link: string }[];
  live: boolean;
  verified: { claim: string; verified: boolean; note?: string }[];
}

export interface ContentPack {
  topic: string;
  niche: string;
  engine: string;
  warnings: string[];
  hook: string;
  instagram: { caption: string; hashtags: string[] };
  youtube: { title: string; description: string; tags: string[] };
  scenes: { text: string; imagePrompt: string }[];
}

export const api = {
  health: () => request<{ ffmpeg: any; publora: any; timezone: string; allowPublish: boolean }>('/health'),
  // Media
  listMedia: () => request<{ media: MediaItem[] }>('/media'),
  deleteMedia: (id: string) => request<{ removed: boolean }>(`/media/${id}`, { method: 'DELETE' }),
  uploadMedia: (files: File[]) => {
    const fd = new FormData();
    files.forEach((f) => fd.append('files', f));
    return fetch(`${BASE}/media/upload`, { method: 'POST', body: fd }).then((r) => r.json());
  },
  generateImage: (prompt: string, aspectRatio: string, model?: string) =>
    request<{ media: MediaItem[]; count: number }>('/generate/image', { method: 'POST', body: JSON.stringify({ prompt, aspectRatio, model }) }),
  generateVoiceover: (text: string) =>
    request<{ media: MediaItem }>('/generate/voiceover', { method: 'POST', body: JSON.stringify({ text }) }),
  generateAudio: (genre: string, duration: number) =>
    request<{ media: MediaItem }>('/generate/audio', { method: 'POST', body: JSON.stringify({ genre, duration }) }),
  generateTextToVideo: (prompt: string, duration: number, aspectRatio: string) =>
    request<{ media: MediaItem }>('/generate/text-to-video', { method: 'POST', body: JSON.stringify({ prompt, duration, aspectRatio }) }),
  generateReels: (topic: string) =>
    request<{ media: MediaItem; warnings: string[]; content: ContentPack; engine: string }>('/generate/reels', { method: 'POST', body: JSON.stringify({ topic }) }),
  // Research & content
  research: (topic: string) => request<{ research: ResearchResult }>('/research', { method: 'POST', body: JSON.stringify({ topic }) }),
  researchGenerate: (topic: string) =>
    request<{ research: ResearchResult; content: ContentPack }>('/research/generate', { method: 'POST', body: JSON.stringify({ topic }) }),
  // Social accounts
  listAccounts: () => request<{ accounts: Account[]; mock: boolean; configured: boolean }>('/social/accounts'),
  refreshAccounts: () => request<{ accounts: Account[] }>('/social/accounts/refresh', { method: 'POST' }),
  testAccount: (id: string) => request<{ id: string; ok: boolean; message?: string }>(`/social/accounts/test/${id}`, { method: 'POST' }),
  disconnectAccount: (id: string) => request<{ account: Account }>('/social/accounts/disconnect', { method: 'POST', body: JSON.stringify({ id }) }),
  reconnectAccount: (id: string) => request<{ account: Account }>('/social/accounts/reconnect', { method: 'POST', body: JSON.stringify({ id }) }),
  // Automation
  parsePrompt: (prompt: string) => request<{ plan: any }>('/automation/parse', { method: 'POST', body: JSON.stringify({ prompt }) }),
  createAutomation: (prompt: string, accountIds: string[], allowPublish: boolean) =>
    request<{ automation: Automation }>('/automation/create', { method: 'POST', body: JSON.stringify({ prompt, accountIds, allowPublish }) }),
  listAutomations: () => request<{ automations: Automation[] }>('/automation'),
  runAutomation: (id: string) => request<{ execution: Execution }>(`/automation/${id}/run`, { method: 'POST' }),
  pauseAutomation: (id: string) => request<{ automation: Automation }>(`/automation/${id}/pause`, { method: 'POST' }),
  resumeAutomation: (id: string) => request<{ automation: Automation }>(`/automation/${id}/resume`, { method: 'POST' }),
  deleteAutomation: (id: string) => request<{ removed: boolean }>(`/automation/${id}`, { method: 'DELETE' }),
  automationHistory: () => request<{ executions: Execution[] }>('/automation/history'),
  // Posts
  listPosts: (status?: string) => request<{ posts: Post[] }>(`/posts${status && status !== 'all' ? `?status=${status}` : ''}`),
  getPost: (id: string) => request<{ post: Post }>(`/posts/${id}`),
  createPost: (body: any) => request<{ post: Post }>('/posts', { method: 'POST', body: JSON.stringify(body) }),
  updatePost: (id: string, body: any) => request<{ post: Post }>(`/posts/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deletePost: (id: string) => request<{ removed: boolean }>(`/posts/${id}`, { method: 'DELETE' }),
  retryPost: (id: string) => request<{ post: Post }>(`/posts/${id}/retry`, { method: 'POST' }),
  calendarRange: (start: string, end: string) => request<{ posts: Post[] }>(`/posts/calendar/range?start=${start}&end=${end}`),
  // Settings
  getSettings: () => request<{ settings: any }>('/settings'),
  saveSettings: (body: any) => request<{ settings: any }>('/settings', { method: 'POST', body: JSON.stringify(body) }),
};
