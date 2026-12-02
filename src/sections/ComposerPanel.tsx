import { useState } from 'react';
import { FilePen, Loader2, Send, CheckCircle2 } from 'lucide-react';
import { api, type Account, type MediaItem } from '../api';

export function ComposerPanel({
  accounts,
  media,
  onPostCreated,
}: {
  accounts: Account[];
  media: MediaItem[];
  onPostCreated: () => void;
}) {
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [hashtags, setHashtags] = useState('');
  const [platforms, setPlatforms] = useState<string[]>(['instagram']);
  const [accountIds, setAccountIds] = useState<string[]>([]);
  const [mediaIds, setMediaIds] = useState<string[]>([]);
  const [format, setFormat] = useState('image');
  const [privacy, setPrivacy] = useState('public');
  const [scheduledTime, setScheduledTime] = useState('');
  const [action, setAction] = useState<'draft' | 'schedule' | 'publish'>('draft');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  const availableAccounts = accounts.filter((a) => platforms.includes(a.platform) && a.connected);

  const togglePlatform = (p: string) => {
    setPlatforms((prev) => (prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]));
    setAccountIds([]);
  };

  const toggleAccount = (id: string) => {
    setAccountIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleMedia = (id: string) => {
    setMediaIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const submit = async () => {
    if (!content.trim()) { setError('Content is required'); return; }
    if (!platforms.length) { setError('Select at least one platform'); return; }
    setBusy(true);
    setError('');
    setDone('');
    try {
      const body: any = {
        title: title || undefined,
        content,
        hashtags: hashtags.split(/[\s,]+/).map((h) => h.replace(/^#/, '')).filter(Boolean),
        platforms,
        accountIds,
        mediaIds,
        format,
        privacy,
        action,
        scheduledTime: action === 'schedule' && scheduledTime ? new Date(scheduledTime).toISOString() : undefined,
      };
      if (platforms.includes('youtube')) {
        body.youtubeTitle = title || content.slice(0, 60);
        body.youtubeDescription = content;
        body.youtubeTags = hashtags.split(/[\s,]+/).map((h) => h.replace(/^#/, '')).filter(Boolean);
      }
      await api.createPost(body);
      setDone('Post created successfully.');
      setContent(''); setTitle(''); setHashtags(''); setMediaIds([]);
      onPostCreated();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5">
        <div className="flex items-center gap-2 text-indigo-300 font-semibold mb-4">
          <FilePen className="w-5 h-5" /> Post Composer
        </div>

        <div className="space-y-4">
          <div>
            <label className="text-xs text-slate-400">Title (optional)</label>
            <input value={title} onChange={(e) => setTitle(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/50 mt-1"
              placeholder="Post title (used for YouTube)" />
          </div>

          <div>
            <label className="text-xs text-slate-400">Content / Caption</label>
            <textarea value={content} onChange={(e) => setContent(e.target.value)} rows={4}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/50 mt-1"
              placeholder="Write your post caption or description..." />
          </div>

          <div>
            <label className="text-xs text-slate-400">Hashtags (space or comma separated)</label>
            <input value={hashtags} onChange={(e) => setHashtags(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/50 mt-1"
              placeholder="#ai #automation #socialmedia" />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-xs text-slate-400">Platform</label>
              <div className="flex gap-2 mt-1">
                {['instagram', 'youtube'].map((p) => (
                  <button key={p} onClick={() => togglePlatform(p)}
                    className={`px-3 py-1.5 rounded-lg text-sm capitalize ${platforms.includes(p) ? 'bg-indigo-500' : 'bg-slate-800'}`}>
                    {p}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="text-xs text-slate-400">Format</label>
              <select value={format} onChange={(e) => setFormat(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-sm mt-1">
                <option value="image">Image</option>
                <option value="reel">Reel / Short (video)</option>
                <option value="carousel">Carousel</option>
              </select>
            </div>
          </div>

          <div>
            <label className="text-xs text-slate-400">Connected account{availableAccounts.length !== 1 ? 's' : ''}</label>
            <div className="flex flex-wrap gap-2 mt-1">
              {availableAccounts.length === 0 ? (
                <span className="text-xs text-slate-500">No connected accounts for selected platforms.</span>
              ) : (
                availableAccounts.map((a) => (
                  <button key={a.id} onClick={() => toggleAccount(a.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs ${accountIds.includes(a.id) ? 'bg-indigo-500' : 'bg-slate-800'}`}>
                    {a.handle || a.name}
                  </button>
                ))
              )}
            </div>
          </div>

          <div>
            <label className="text-xs text-slate-400">Media ({mediaIds.length} selected)</label>
            <div className="flex flex-wrap gap-2 mt-1 max-h-32 overflow-y-auto">
              {media.length === 0 ? (
                <span className="text-xs text-slate-500">No media in library.</span>
              ) : (
                media.slice(0, 12).map((m) => (
                  <button key={m.id} onClick={() => toggleMedia(m.id)}
                    className={`relative ${mediaIds.includes(m.id) ? 'ring-2 ring-indigo-500' : ''} rounded overflow-hidden`}>
                    {m.type === 'image' && <img src={m.url} alt="" className="w-12 h-12 object-cover" />}
                    {m.type === 'video' && <video src={m.url} className="w-12 h-12 object-cover" />}
                    {m.type === 'audio' && <div className="w-12 h-12 flex items-center justify-center bg-slate-800 text-[10px]">audio</div>}
                  </button>
                ))
              )}
            </div>
          </div>

          {platforms.includes('youtube') && (
            <div>
              <label className="text-xs text-slate-400">Privacy</label>
              <select value={privacy} onChange={(e) => setPrivacy(e.target.value)}
                className="bg-slate-950 border border-slate-700 rounded-lg p-2 text-sm mt-1">
                <option value="public">Public</option>
                <option value="unlisted">Unlisted</option>
                <option value="private">Private</option>
              </select>
            </div>
          )}

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="text-xs text-slate-400">Action</label>
              <select value={action} onChange={(e) => setAction(e.target.value as any)}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-sm mt-1">
                <option value="draft">Save draft</option>
                <option value="schedule">Schedule</option>
                <option value="publish">Publish now</option>
              </select>
            </div>
            {action === 'schedule' && (
              <div className="col-span-2">
                <label className="text-xs text-slate-400">Schedule time (IST)</label>
                <input type="datetime-local" value={scheduledTime} onChange={(e) => setScheduledTime(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-sm mt-1" />
              </div>
            )}
          </div>

          {error && <div className="text-sm text-rose-400">{error}</div>}
          {done && <div className="text-sm text-emerald-400 flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4" /> {done}</div>}

          <button onClick={submit} disabled={busy}
            className="px-5 py-2.5 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-sm font-semibold disabled:opacity-50 flex items-center gap-2">
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            {action === 'publish' ? 'Publish now' : action === 'schedule' ? 'Schedule post' : 'Save draft'}
          </button>
        </div>
      </div>
    </div>
  );
}
