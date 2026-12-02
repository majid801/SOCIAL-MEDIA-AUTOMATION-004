import { useState } from 'react';
import { Search, Loader2, ShieldCheck, AlertTriangle, Link2, ArrowRight } from 'lucide-react';
import { api, type ResearchResult, type ContentPack } from '../api';

export function ResearchPanel({ onContentReady }: { onContentReady: () => void }) {
  const [topic, setTopic] = useState('AI news');
  const [busy, setBusy] = useState(false);
  const [research, setResearch] = useState<ResearchResult | null>(null);
  const [content, setContent] = useState<ContentPack | null>(null);
  const [error, setError] = useState('');

  const run = async (withGenerate: boolean) => {
    if (!topic.trim()) return;
    setBusy(true);
    setError('');
    setResearch(null);
    setContent(null);
    try {
      const r = withGenerate ? await api.researchGenerate(topic) : await api.research(topic);
      setResearch(r.research);
      if (withGenerate) setContent(r.content);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5">
        <div className="flex gap-2">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500" />
            <input
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && run(false)}
              placeholder="Research topic, e.g. AI news, Python programming, renewable energy"
              className="w-full bg-slate-950 border border-slate-700 rounded-lg pl-10 pr-3 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
            />
          </div>
          <button onClick={() => run(false)} disabled={busy} className="px-4 py-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm flex items-center gap-2">
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />} Research
          </button>
          <button onClick={() => run(true)} disabled={busy} className="px-4 py-3 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-sm font-semibold flex items-center gap-2">
            <ArrowRight className="w-4 h-4" /> Research + Generate
          </button>
        </div>
        {error && <div className="mt-2 text-sm text-rose-400">{error}</div>}
      </div>

      {research && (
        <div className="space-y-4 animate-fade-in">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-semibold">Research Brief: {research.topic}</h3>
              <span className={`text-xs px-2 py-1 rounded ${research.live ? 'bg-emerald-500/15 text-emerald-400' : 'bg-amber-500/15 text-amber-400'}`}>
                {research.live ? 'Live feeds' : 'Synthesized'}
              </span>
            </div>
            <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-wrap">{research.brief}</p>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5">
            <h3 className="font-semibold text-sm mb-3">Key Points</h3>
            <ul className="space-y-1.5">
              {research.points.map((p, i) => (
                <li key={i} className="text-sm text-slate-300 flex gap-2">
                  <span className="text-indigo-400 mt-0.5">•</span>{p}
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5">
            <h3 className="font-semibold text-sm mb-3 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" /> Fact Verification
            </h3>
            <div className="space-y-2">
              {research.verified.map((v, i) => (
                <div key={i} className="flex items-start gap-2 text-sm">
                  <span className={v.verified ? 'text-emerald-400 mt-0.5' : 'text-amber-400 mt-0.5'}>
                    {v.verified ? '✓' : '!'}
                  </span>
                  <div>
                    <div className="text-slate-200">{v.claim}</div>
                    {v.note && <div className="text-xs text-slate-500">{v.note}</div>}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {research.sources.length > 0 && (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5">
              <h3 className="font-semibold text-sm mb-3 flex items-center gap-2">
                <Link2 className="w-4 h-4 text-sky-400" /> Sources
              </h3>
              <div className="space-y-1.5">
                {research.sources.map((s, i) => (
                  <a key={i} href={s.link} target="_blank" rel="noreferrer" className="block text-sm text-sky-400 hover:text-sky-300">
                    {s.title}
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {content && (
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-5">
          <div className="flex items-center justify-between mb-2">
            <h3 className="font-semibold">Generated Content ({content.engine})</h3>
            <button onClick={onContentReady} className="text-xs text-indigo-400 hover:text-indigo-300">Go to generator →</button>
          </div>
          {content.warnings.length > 0 && (
            <div className="flex items-start gap-1.5 text-xs text-amber-400 mb-2">
              <AlertTriangle className="w-4 h-4 shrink-0" /> {content.warnings.join('; ')}
            </div>
          )}
          <div className="text-sm text-slate-300 space-y-2">
            <div><span className="text-slate-500">Hook:</span> {content.hook}</div>
            <div><span className="text-slate-500">IG caption:</span> {content.instagram.caption}</div>
            <div><span className="text-slate-500">IG hashtags:</span> {content.instagram.hashtags.join(' ')}</div>
            <div><span className="text-slate-500">YT title:</span> {content.youtube.title}</div>
          </div>
        </div>
      )}
    </div>
  );
}
