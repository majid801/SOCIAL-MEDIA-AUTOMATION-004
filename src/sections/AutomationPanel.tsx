import { useState } from 'react';
import { Play, Pause, RotateCw, Trash2, Loader2, Plus, Calendar } from 'lucide-react';
import { api, type Automation, type Account } from '../api';
import { AutomationSearchBar } from '../App';

export function AutomationPanel({
  automations,
  accounts,
  onChanged,
  onNavigate,
}: {
  automations: Automation[];
  accounts: Account[];
  onChanged: () => void;
  onNavigate: (s: any) => void;
}) {
  const [running, setRunning] = useState<string | null>(null);
  const [result, setResult] = useState<{ name: string; status: string; msg: string } | null>(null);

  const run = async (a: Automation) => {
    setRunning(a.id);
    setResult(null);
    try {
      const r = await api.runAutomation(a.id);
      const e = r.execution;
      setResult({
        name: a.name || a.topic || a.id,
        status: e.status,
        msg: `${e.postsCreated} created · ${e.postsPublished} published in ${e.durationMs || 0}ms`,
      });
      onChanged();
    } catch (err: any) {
      setResult({ name: a.name || a.id, status: 'failed', msg: err.message });
    } finally {
      setRunning(null);
    }
  };

  const toggle = async (a: Automation) => {
    if (a.enabled) await api.pauseAutomation(a.id);
    else await api.resumeAutomation(a.id);
    onChanged();
  };

  const remove = async (a: Automation) => {
    await api.deleteAutomation(a.id);
    onChanged();
  };

  return (
    <div className="space-y-6 max-w-6xl">
      <AutomationSearchBar onCreated={onChanged} />

      {result && (
        <div
          className={`rounded-xl border p-4 animate-fade-in flex items-start gap-3 ${
            result.status === 'success'
              ? 'border-emerald-500/30 bg-emerald-500/5'
              : 'border-rose-500/30 bg-rose-500/5'
          }`}
        >
          <div className="text-sm">
            <div className={`font-semibold ${result.status === 'success' ? 'text-emerald-300' : 'text-rose-300'}`}>
              {result.status.toUpperCase()} — {result.name}
            </div>
            <div className="text-slate-300 text-sm mt-0.5">{result.msg}</div>
          </div>
        </div>
      )}

      <div>
        <h3 className="font-semibold mb-3">Scheduled Automations ({automations.length})</h3>
        {automations.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-700 p-8 text-center text-slate-500 text-sm">
            No automations yet. Use the search bar above to create your first one.
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {automations.map((a) => (
              <div key={a.id} className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5 animate-fade-in">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold flex items-center gap-2">
                      {a.name || a.topic || 'Automation'}
                      <span className={`text-[10px] px-1.5 py-0.5 rounded ${a.enabled ? 'bg-emerald-500/15 text-emerald-400' : 'bg-slate-700 text-slate-400'}`}>
                        {a.enabled ? 'active' : 'paused'}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5 line-clamp-2">{a.prompt || a.topic}</div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs mt-3">
                  <Info label="Platforms" value={a.platforms.join(', ') || '—'} />
                  <Info label="Format" value={a.format || '—'} />
                  <Info label="Frequency" value={a.frequency || '—'} />
                  <Info label="Time" value={a.time || '—'} />
                  <Info label="Posts / run" value={String(a.count)} />
                  <Info label="Next run" value={a.nextRun ? new Date(a.nextRun).toLocaleString() : '—'} />
                </div>
                <div className="flex flex-wrap gap-2 mt-4">
                  <button
                    onClick={() => run(a)}
                    disabled={running === a.id}
                    className="px-3 py-1.5 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-sm font-medium disabled:opacity-50 flex items-center gap-1.5"
                  >
                    {running === a.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                    Run now
                  </button>
                  <button
                    onClick={() => toggle(a)}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm flex items-center gap-1.5"
                  >
                    {a.enabled ? <Pause className="w-3.5 h-3.5" /> : <RotateCw className="w-3.5 h-3.5" />}
                    {a.enabled ? 'Pause' : 'Resume'}
                  </button>
                  <button
                    onClick={() => onNavigate('history')}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm flex items-center gap-1.5"
                  >
                    <Calendar className="w-3.5 h-3.5" /> History
                  </button>
                  <button
                    onClick={() => remove(a)}
                    className="px-3 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 text-sm flex items-center gap-1.5 ml-auto"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-4 text-xs text-slate-400 leading-relaxed">
        <Plus className="w-4 h-4 inline mr-1 text-indigo-400" />
        Automations run persistently in the backend via a timezone-aware cron scheduler
        (default <code>Asia/Kolkata</code>). They execute research → content → media → preview →
        scheduling → publishing → verification without a browser open. Recurring runs skip duplicate
        executions and log every attempt in Automation History.
      </div>
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <span className="text-[10px] uppercase tracking-wide text-slate-500">{label}</span>
      <div className="text-slate-200">{value}</div>
    </div>
  );
}
