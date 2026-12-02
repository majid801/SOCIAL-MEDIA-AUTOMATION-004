import { useState, useEffect, useCallback } from 'react';
import {
  Sparkles, LayoutDashboard, Users, Search, Wand2, Images, FilePen,
  CalendarDays, Clock, CheckCircle2, XCircle, History, Settings as SettingsIcon,
  Instagram, Youtube, Plus, Trash2, Play, Pause, RotateCw, RefreshCw,
  Loader2, AlertTriangle, CircleDot, Upload, Send,
} from 'lucide-react';
import { api, type Account, type MediaItem, type Post, type Automation, type Execution } from './api';
import { AutomationPanel } from './sections/AutomationPanel';
import { AccountsPanel } from './sections/AccountsPanel';
import { ResearchPanel } from './sections/ResearchPanel';
import { GeneratorPanel } from './sections/GeneratorPanel';
import { MediaPanel } from './sections/MediaPanel';
import { ComposerPanel } from './sections/ComposerPanel';
import { CalendarPanel } from './sections/CalendarPanel';
import { PostsPanel } from './sections/PostsPanel';
import { HistoryPanel } from './sections/HistoryPanel';
import { SettingsPanel } from './sections/SettingsPanel';

type SectionId =
  | 'dashboard' | 'automation' | 'accounts' | 'research' | 'generator'
  | 'media' | 'composer' | 'calendar' | 'scheduled' | 'published' | 'failed'
  | 'history' | 'settings';

const NAV: { id: SectionId; label: string; icon: any }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'automation', label: 'AI Automation', icon: Sparkles },
  { id: 'accounts', label: 'Connected Accounts', icon: Users },
  { id: 'research', label: 'Content Research', icon: Search },
  { id: 'generator', label: 'Content Generator', icon: Wand2 },
  { id: 'media', label: 'Media Library', icon: Images },
  { id: 'composer', label: 'Post Composer', icon: FilePen },
  { id: 'calendar', label: 'Scheduling Calendar', icon: CalendarDays },
  { id: 'scheduled', label: 'Scheduled Posts', icon: Clock },
  { id: 'published', label: 'Published Posts', icon: CheckCircle2 },
  { id: 'failed', label: 'Failed Posts', icon: XCircle },
  { id: 'history', label: 'Automation History', icon: History },
  { id: 'settings', label: 'Settings', icon: SettingsIcon },
];

export default function App() {
  const [section, setSection] = useState<SectionId>('dashboard');
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [automations, setAutomations] = useState<Automation[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [media, setMedia] = useState<MediaItem[]>([]);
  const [history, setHistory] = useState<Execution[]>([]);
  const [health, setHealth] = useState<any>(null);
  const [refreshing, setRefreshing] = useState(false);

  const refreshAll = useCallback(async () => {
    setRefreshing(true);
    try {
      const [acc, aut, pst, med, hist, h] = await Promise.allSettled([
        api.listAccounts(),
        api.listAutomations(),
        api.listPosts(),
        api.listMedia(),
        api.automationHistory(),
        api.health(),
      ]);
      if (acc.status === 'fulfilled') setAccounts(acc.value.accounts);
      if (aut.status === 'fulfilled') setAutomations(aut.value.automations);
      if (pst.status === 'fulfilled') setPosts(pst.value.posts);
      if (med.status === 'fulfilled') setMedia(med.value.media);
      if (hist.status === 'fulfilled') setHistory(hist.value.executions);
      if (h.status === 'fulfilled') setHealth(h.value);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  // Poll for scheduler nextRun / status changes (lightweight).
  useEffect(() => {
    const t = setInterval(() => {
      api.listAutomations().then((r) => setAutomations(r.automations)).catch(() => {});
      api.automationHistory().then((r) => setHistory(r.executions)).catch(() => {});
    }, 15000);
    return () => clearInterval(t);
  }, []);

  const stats = {
    accounts: accounts.filter((a) => a.connected).length,
    automations: automations.length,
    active: automations.filter((a) => a.enabled).length,
    scheduled: posts.filter((p) => p.status === 'scheduled').length,
    published: posts.filter((p) => p.status === 'published').length,
    failed: posts.filter((p) => p.status === 'failed').length,
    media: media.length,
  };

  const platformIcon = (p: string) =>
    p === 'instagram' ? <Instagram className="w-4 h-4 text-fuchsia-400" /> : <Youtube className="w-4 h-4 text-red-400" />;

  return (
    <div className="min-h-full flex bg-slate-950 text-slate-100">
      {/* Sidebar */}
      <aside className="w-60 shrink-0 border-r border-slate-800 bg-slate-900/60 flex flex-col sticky top-0 h-screen">
        <div className="px-5 py-5 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-fuchsia-500 flex items-center justify-center shadow-lg shadow-indigo-500/30">
              <Sparkles className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="font-bold leading-tight">AI Media Studio</div>
              <div className="text-[10px] text-slate-400 tracking-wide uppercase">Automation</div>
            </div>
          </div>
        </div>
        <nav className="flex-1 overflow-y-auto py-3 px-2 space-y-0.5">
          {NAV.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setSection(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                  active
                    ? 'bg-indigo-500/15 text-indigo-300 border border-indigo-500/30'
                    : 'text-slate-300 hover:bg-slate-800/60 hover:text-slate-100 border border-transparent'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
        <div className="px-4 py-3 border-t border-slate-800 text-[11px] text-slate-500">
          <div className="flex items-center justify-between">
            <span>ffmpeg</span>
            <span className={health?.ffmpeg?.available ? 'text-emerald-400' : 'text-rose-400'}>
              {health?.ffmpeg?.available ? 'ready' : 'unavailable'}
            </span>
          </div>
          <div className="flex items-center justify-between mt-1">
            <span>Publora</span>
            <span className={health?.publora?.configured ? 'text-emerald-400' : 'text-amber-400'}>
              {health?.publora?.mock ? 'mock' : health?.publora?.configured ? 'live' : 'off'}
            </span>
          </div>
        </div>
      </aside>

      {/* Main */}
      <main className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-10 bg-slate-950/80 backdrop-blur border-b border-slate-800">
          <div className="px-8 py-4 flex items-center justify-between gap-4">
            <h1 className="text-lg font-semibold">
              {NAV.find((n) => n.id === section)?.label || 'Dashboard'}
            </h1>
            <button
              onClick={refreshAll}
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm text-slate-300 transition-colors"
            >
              {refreshing ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
              Refresh
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-8">
          {section === 'dashboard' && (
            <Dashboard
              stats={stats}
              accounts={accounts}
              automations={automations}
              history={history}
              health={health}
              platformIcon={platformIcon}
              onNavigate={setSection}
            />
          )}
          {section === 'automation' && (
            <AutomationPanel
              automations={automations}
              accounts={accounts}
              onChanged={refreshAll}
              onNavigate={setSection}
            />
          )}
          {section === 'accounts' && (
            <AccountsPanel accounts={accounts} mock={health?.publora?.mock} onChanged={refreshAll} />
          )}
          {section === 'research' && <ResearchPanel onContentReady={() => setSection('generator')} />}
          {section === 'generator' && <GeneratorPanel onMediaReady={() => setSection('media')} />}
          {section === 'media' && <MediaPanel media={media} onChanged={refreshAll} />}
          {section === 'composer' && (
            <ComposerPanel accounts={accounts} media={media} onPostCreated={refreshAll} />
          )}
          {section === 'calendar' && <CalendarPanel />}
          {section === 'scheduled' && <PostsPanel posts={posts.filter((p) => p.status === 'scheduled')} status="scheduled" accounts={accounts} onChanged={refreshAll} />}
          {section === 'published' && <PostsPanel posts={posts.filter((p) => p.status === 'published')} status="published" accounts={accounts} onChanged={refreshAll} />}
          {section === 'failed' && <PostsPanel posts={posts.filter((p) => p.status === 'failed')} status="failed" accounts={accounts} onChanged={refreshAll} />}
          {section === 'history' && <HistoryPanel history={history} />}
          {section === 'settings' && <SettingsPanel health={health} onChanged={refreshAll} />}
        </div>
      </main>
    </div>
  );
}

function StatCard({ label, value, icon, tint }: { label: string; value: number | string; icon: any; tint: string }) {
  const Icon = icon;
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5 animate-fade-in">
      <div className="flex items-center justify-between">
        <span className="text-sm text-slate-400">{label}</span>
        <Icon className={`w-5 h-5 ${tint}`} />
      </div>
      <div className="text-3xl font-bold mt-2">{value}</div>
    </div>
  );
}

function Dashboard({ stats, accounts, automations, history, health, platformIcon, onNavigate }: any) {
  return (
    <div className="space-y-8 max-w-6xl">
      {/* AI Automation search bar — the centerpiece */}
      <div className="rounded-2xl border border-indigo-500/30 bg-gradient-to-br from-indigo-500/10 via-slate-900/60 to-fuchsia-500/10 p-6 animate-fade-in">
        <div className="flex items-center gap-2 text-indigo-300 font-semibold mb-1">
          <Sparkles className="w-5 h-5" />
          AI Automation Search Bar
        </div>
        <p className="text-sm text-slate-400 mb-4">
          Describe what you want in plain language. The agent researches, generates, previews, schedules,
          publishes, and verifies the full workflow automatically.
        </p>
        <AutomationSearchBar
          onCreated={() => onNavigate('automation')}
        />
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard label="Connected Accounts" value={stats.accounts} icon={Users} tint="text-fuchsia-400" />
        <StatCard label="Automations" value={stats.automations} icon={Sparkles} tint="text-indigo-400" />
        <StatCard label="Published" value={stats.published} icon={CheckCircle2} tint="text-emerald-400" />
        <StatCard label="Failed" value={stats.failed} icon={XCircle} tint="text-rose-400" />
        <StatCard label="Scheduled" value={stats.scheduled} icon={Clock} tint="text-amber-400" />
        <StatCard label="Media Items" value={stats.media} icon={Images} tint="text-sky-400" />
        <StatCard label="Active Jobs" value={stats.active} icon={CircleDot} tint="text-emerald-400" />
        <StatCard label="Timezone" value={health?.timezone || 'Asia/Kolkata'} icon={CalendarDays} tint="text-teal-400" />
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        {/* Active automations */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold text-sm">Active Automations</h3>
            <button onClick={() => onNavigate('automation')} className="text-xs text-indigo-400 hover:text-indigo-300">
              Manage →
            </button>
          </div>
          {automations.length === 0 ? (
            <p className="text-sm text-slate-500 py-4 text-center">No automations yet — create one above.</p>
          ) : (
            <div className="space-y-2">
              {automations.slice(0, 4).map((a: Automation) => (
                <div key={a.id} className="flex items-center gap-3 rounded-lg bg-slate-800/40 p-3">
                  <span className={`w-2 h-2 rounded-full ${a.enabled ? 'bg-emerald-400 pulse-dot' : 'bg-slate-600'}`} />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium truncate">{a.name || a.topic || 'Automation'}</div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {a.platforms.map((p: string) => p).join(', ')} · {a.frequency} · next: {a.nextRun ? new Date(a.nextRun).toLocaleString() : '—'}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent executions */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold text-sm">Recent Runs</h3>
            <button onClick={() => onNavigate('history')} className="text-xs text-indigo-400 hover:text-indigo-300">
              View all →
            </button>
          </div>
          {history.length === 0 ? (
            <p className="text-sm text-slate-500 py-4 text-center">No executions yet.</p>
          ) : (
            <div className="space-y-2">
              {history.slice(0, 4).map((e: Execution) => (
                <div key={e.id} className="flex items-center gap-3 rounded-lg bg-slate-800/40 p-3">
                  <span className={`w-2 h-2 rounded-full ${
                    e.status === 'success' ? 'bg-emerald-400' : e.status === 'failed' ? 'bg-rose-400' : 'bg-amber-400'
                  }`} />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium truncate">{e.automationName}</div>
                    <div className="text-[11px] text-slate-500">
                      {e.status} · {e.postsCreated} created · {e.postsPublished} published
                    </div>
                  </div>
                  <span className="text-[11px] text-slate-500">{new Date(e.startedAt).toLocaleTimeString()}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Connected accounts */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-semibold text-sm">Connected Social Accounts</h3>
          <button onClick={() => onNavigate('accounts')} className="text-xs text-indigo-400 hover:text-indigo-300">
            Manage →
          </button>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {accounts.length === 0 ? (
            <p className="text-sm text-slate-500 py-4 col-span-full text-center">No accounts connected.</p>
          ) : (
            accounts.map((a: Account) => (
              <div key={a.id} className="flex items-center gap-3 rounded-lg bg-slate-800/40 p-3">
                <span className="text-lg">{platformIcon(a.platform)}</span>
                <div className="min-w-0">
                  <div className="text-sm font-medium truncate">{a.handle || a.name}</div>
                  <div className="text-[11px] text-emerald-400">{a.connected ? 'connected' : 'disconnected'}</div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

/** The central AI automation search bar, reused on dashboard + automation page. */
export function AutomationSearchBar({ onCreated }: { onCreated?: () => void }) {
  const [prompt, setPrompt] = useState('');
  const [plan, setPlan] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [accounts, setAccounts] = useState<Account[]>([]);

  useEffect(() => {
    api.listAccounts().then((r) => setAccounts(r.accounts)).catch(() => {});
  }, []);

  const parse = async () => {
    if (!prompt.trim()) return;
    setBusy(true);
    setError('');
    setPlan(null);
    try {
      const r = await api.parsePrompt(prompt);
      setPlan(r.plan);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const create = async () => {
    if (!prompt.trim()) return;
    setBusy(true);
    setError('');
    try {
      await api.createAutomation(prompt, [], true);
      setPrompt('');
      setPlan(null);
      onCreated?.();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl bg-slate-950/60 border border-slate-700 p-4">
      <div className="flex gap-2">
        <div className="flex-1 relative">
          <Sparkles className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-indigo-400" />
          <input
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && parse()}
            placeholder="e.g. Two Instagram posts daily at 9 AM about AI news, or a YouTube Short about Python programming every morning"
            className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-10 pr-3 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500"
          />
        </div>
        <button
          onClick={parse}
          disabled={busy || !prompt.trim()}
          className="px-4 py-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm font-medium disabled:opacity-50 flex items-center gap-2"
        >
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
          Understand
        </button>
        <button
          onClick={create}
          disabled={busy || !prompt.trim()}
          className="px-4 py-3 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-sm font-semibold disabled:opacity-50 flex items-center gap-2"
        >
          <Send className="w-4 h-4" />
          Create & Schedule
        </button>
      </div>

      {error && (
        <div className="mt-2 text-sm text-rose-400 flex items-center gap-1.5">
          <AlertTriangle className="w-4 h-4" /> {error}
        </div>
      )}

      {plan && (
        <div className="mt-3 rounded-lg border border-indigo-500/30 bg-indigo-500/5 p-3 animate-fade-in">
          <div className="text-xs font-semibold text-indigo-300 uppercase tracking-wide mb-2">
            Planned automation
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-1 text-sm">
            <Field label="Platforms" value={plan.platforms?.join(', ') || '—'} />
            <Field label="Format" value={plan.format || '—'} />
            <Field label="Topic" value={plan.topic || '—'} />
            <Field label="Frequency" value={plan.frequency || '—'} />
            <Field label="Time" value={plan.time || '—'} />
            <Field label="Posts" value={String(plan.count || 1)} />
            <Field label="Timezone" value={plan.timezone || 'Asia/Kolkata'} />
            <Field label="Cron" value={plan.cron || '—'} />
            <Field label="Publish" value={plan.allowPublish ? 'Yes' : 'Draft'} />
          </div>
          {accounts.length > 0 && (
            <div className="mt-2 text-xs text-slate-400">
              Will use connected: {accounts.filter((a) => plan.platforms?.includes(a.platform)).map((a) => a.handle || a.name).join(', ') || 'no matching connected account'}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <span className="text-[10px] uppercase tracking-wide text-slate-500">{label}</span>
      <div className="text-slate-200 font-medium">{value}</div>
    </div>
  );
}
