import { useState } from 'react';
import { Instagram, Youtube, RotateCw, Trash2, ExternalLink, Clock, CheckCircle2, XCircle, FileText } from 'lucide-react';
import { api, type Post, type Account } from '../api';

export function PostsPanel({
  posts,
  status,
  accounts,
  onChanged,
}: {
  posts: Post[];
  status: 'scheduled' | 'published' | 'failed';
  accounts: Account[];
  onChanged: () => void;
}) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const retry = async (p: Post) => {
    setBusy(p.id);
    try {
      await api.retryPost(p.id);
      onChanged();
    } catch (e: any) {
      alert(e.message);
    } finally {
      setBusy(null);
    }
  };

  const remove = async (p: Post) => {
    await api.deletePost(p.id);
    onChanged();
  };

  const statusMeta = {
    scheduled: { icon: Clock, color: 'text-amber-400', label: 'Scheduled' },
    published: { icon: CheckCircle2, color: 'text-emerald-400', label: 'Published' },
    failed: { icon: XCircle, color: 'text-rose-400', label: 'Failed' },
  } as const;
  const meta = statusMeta[status];
  const Icon = meta.icon;

  return (
    <div className="space-y-4 max-w-5xl">
      <div className="flex items-center gap-2 text-sm text-slate-400">
        <Icon className={`w-4 h-4 ${meta.color}`} /> {posts.length} {meta.label.toLowerCase()} post(s)
      </div>

      {posts.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-700 p-10 text-center text-slate-500 text-sm">
          No {meta.label.toLowerCase()} posts.
        </div>
      ) : (
        <div className="space-y-3">
          {posts.map((p) => {
            const acct = (p.accountIds || []).map((id) => accounts.find((a) => a.id === id)?.handle).filter(Boolean).join(', ');
            return (
              <div key={p.id} className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5">
                <div className="flex items-start gap-3">
                  <div className="flex gap-1.5 mt-0.5">
                    {p.platforms.includes('instagram') && <Instagram className="w-4 h-4 text-fuchsia-400" />}
                    {p.platforms.includes('youtube') && <Youtube className="w-4 h-4 text-red-400" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-medium truncate">{p.title || p.youtubeTitle || 'Untitled post'}</span>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded ${meta.color} bg-slate-800`}>{p.status}</span>
                    </div>
                    <div className="text-xs text-slate-500 mt-1">
                      {p.format} · {acct || 'no account'}
                      {p.scheduledTime && ` · ${new Date(p.scheduledTime).toLocaleString()}`}
                      {p.retryCount > 0 && ` · retried ${p.retryCount}×`}
                    </div>
                  </div>
                  <div className="flex gap-1">
                    {status === 'failed' && (
                      <button onClick={() => retry(p)} disabled={busy === p.id}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50" title="Retry">
                        <RotateCw className={`w-3.5 h-3.5 ${busy === p.id ? 'animate-spin' : ''}`} />
                      </button>
                    )}
                    {p.publishedUrl && (
                      <a href={p.publishedUrl} target="_blank" rel="noreferrer"
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700" title="View post">
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                    <button onClick={() => remove(p)} className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400" title="Delete">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {p.mediaUrls?.[0] && (
                  <div className="mt-3 flex gap-2">
                    {p.mediaUrls.slice(0, 3).map((u, i) =>
                      p.format === 'reel' || u.endsWith('.mp4') ? (
                        <video key={i} src={u} className="w-24 h-24 rounded object-cover" muted />
                      ) : (
                        <img key={i} src={u} alt="" className="w-24 h-24 rounded object-cover" />
                      ),
                    )}
                  </div>
                )}

                <button onClick={() => setExpanded(expanded === p.id ? null : p.id)} className="mt-3 text-xs text-indigo-400 hover:text-indigo-300 flex items-center gap-1">
                  <FileText className="w-3.5 h-3.5" /> {expanded === p.id ? 'Hide' : 'View'} caption
                </button>
                {expanded === p.id && (
                  <div className="mt-2 text-sm text-slate-300 whitespace-pre-wrap bg-slate-950/50 rounded-lg p-3 animate-fade-in">
                    {p.content || p.youtubeDescription || '(no caption)'}
                    {p.hashtags?.length > 0 && <div className="mt-2 text-xs text-sky-400">{p.hashtags.join(' ')}</div>}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
