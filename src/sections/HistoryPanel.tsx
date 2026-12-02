import { useState } from 'react';
import { CheckCircle2, XCircle, Loader2, ChevronDown, ChevronRight } from 'lucide-react';
import { api, type Execution } from '../api';

export function HistoryPanel({ history }: { history: Execution[] }) {
  const [expanded, setExpanded] = useState<string | null>(null);

  const statusMeta = (s: string) => {
    if (s === 'success') return { icon: CheckCircle2, color: 'text-emerald-400' };
    if (s === 'failed') return { icon: XCircle, color: 'text-rose-400' };
    return { icon: Loader2, color: 'text-amber-400' };
  };

  return (
    <div className="space-y-3 max-w-4xl">
      {history.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-700 p-10 text-center text-slate-500 text-sm">
          No automation runs yet.
        </div>
      ) : (
        history.map((e) => {
          const meta = statusMeta(e.status);
          const Icon = meta.icon;
          const open = expanded === e.id;
          return (
            <div key={e.id} className="rounded-2xl border border-slate-800 bg-slate-900/50 p-4">
              <button onClick={() => setExpanded(open ? null : e.id)} className="w-full flex items-center gap-3 text-left">
                <Icon className={`w-4 h-4 ${meta.color} ${e.status === 'running' ? 'animate-spin' : ''}`} />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium truncate">{e.automationName}</div>
                  <div className="text-xs text-slate-500">
                    {e.status} · {e.postsCreated} created · {e.postsPublished} published
                    {e.durationMs != null && ` · ${e.durationMs}ms`}
                    {' · '} {new Date(e.startedAt).toLocaleString()}
                  </div>
                </div>
                {open ? <ChevronDown className="w-4 h-4 text-slate-500" /> : <ChevronRight className="w-4 h-4 text-slate-500" />}
              </button>
              {open && (
                <div className="mt-3 animate-fade-in">
                  {e.error && (
                    <div className="text-sm text-rose-400 bg-rose-500/5 rounded-lg p-2 mb-2">{e.error}</div>
                  )}
                  <div className="space-y-1 max-h-64 overflow-y-auto">
                    {e.logs.map((l, i) => (
                      <div key={i} className={`text-xs font-mono ${
                        l.level === 'error' ? 'text-rose-400' : l.level === 'warn' ? 'text-amber-400' : 'text-slate-400'
                      }`}>
                        <span className="text-slate-600">{new Date(l.ts).toLocaleTimeString()}</span> [{l.level}] {l.message}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}
