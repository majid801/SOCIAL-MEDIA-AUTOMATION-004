import { useState, useEffect } from 'react';
import { Save, Loader2, CheckCircle2, AlertTriangle } from 'lucide-react';
import { api } from '../api';

export function SettingsPanel({ health, onChanged }: { health: any; onChanged: () => void }) {
  const [settings, setSettings] = useState<any>(null);
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [allowPublish, setAllowPublish] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    api.getSettings().then((r) => {
      setSettings(r.settings);
      setTimezone(r.settings.defaultTimezone);
      setAllowPublish(r.settings.allowPublish);
    }).catch(() => {});
  }, []);

  const save = async () => {
    setBusy(true);
    setMsg('');
    try {
      await api.saveSettings({ defaultTimezone: timezone, allowPublish });
      setMsg('Settings saved.');
      onChanged();
    } catch (e: any) {
      setMsg(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6 max-w-2xl">
      {/* System status */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5">
        <h3 className="font-semibold mb-3">System Status</h3>
        <div className="space-y-2 text-sm">
          <Row label="FFmpeg" value={health?.ffmpeg?.available ? 'Ready' : 'Unavailable'} ok={health?.ffmpeg?.available} />
          <Row label="Publora" value={health?.publora?.mock ? 'Mock mode' : health?.publora?.configured ? 'Configured (live)' : 'Not configured'}
            ok={health?.publora?.configured} />
          <Row label="Timezone" value={health?.timezone || 'Asia/Kolkata'} ok />
          <Row label="Publish guard" value={health?.allowPublish ? 'Enabled' : 'Disabled'} ok={health?.allowPublish} />
        </div>
      </div>

      {/* Preferences */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5">
        <h3 className="font-semibold mb-3">Preferences</h3>
        <div className="space-y-4">
          <div>
            <label className="text-xs text-slate-400">Default timezone</label>
            <select value={timezone} onChange={(e) => setTimezone(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-sm mt-1">
              <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
              <option value="UTC">UTC</option>
              <option value="America/New_York">America/New_York</option>
              <option value="Europe/London">Europe/London</option>
              <option value="America/Los_Angeles">America/Los_Angeles</option>
            </select>
          </div>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={allowPublish} onChange={(e) => setAllowPublish(e.target.checked)} className="w-4 h-4 accent-indigo-500" />
            <div>
              <div className="text-sm">Allow automatic publishing</div>
              <div className="text-xs text-slate-500">When off, automations save posts as drafts instead of publishing.</div>
            </div>
          </label>
        </div>
        {msg && (
          <div className={`mt-3 text-sm flex items-center gap-1.5 ${msg.includes('saved') ? 'text-emerald-400' : 'text-rose-400'}`}>
            {msg.includes('saved') ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />} {msg}
          </div>
        )}
        <button onClick={save} disabled={busy}
          className="mt-4 px-5 py-2 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-sm font-semibold disabled:opacity-50 flex items-center gap-2">
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save settings
        </button>
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-4 text-xs text-slate-400 leading-relaxed">
        API keys (Publora, Gemini) are stored only in the backend <code>.env</code> file and never
        exposed to the frontend. The publish guard above is a safety toggle that applies globally.
      </div>
    </div>
  );
}

function Row({ label, value, ok }: { label: string; value: string; ok: boolean }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-slate-400">{label}</span>
      <span className={`font-medium flex items-center gap-1.5 ${ok ? 'text-emerald-400' : 'text-amber-400'}`}>
        {ok ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
        {value}
      </span>
    </div>
  );
}
