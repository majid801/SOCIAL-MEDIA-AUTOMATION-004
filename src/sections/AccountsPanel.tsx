import { useState } from 'react';
import { RefreshCw, CheckCircle2, XCircle, Loader2, Instagram, Youtube, Plus } from 'lucide-react';
import { api, type Account } from '../api';

export function AccountsPanel({
  accounts,
  mock,
  onChanged,
}: {
  accounts: Account[];
  mock: boolean | undefined;
  onChanged: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [testing, setTesting] = useState<string | null>(null);

  const refresh = async () => {
    setBusy(true);
    setMsg('');
    try {
      await api.refreshAccounts();
      onChanged();
    } catch (e: any) {
      setMsg(e.message);
    } finally {
      setBusy(false);
    }
  };

  const test = async (id: string) => {
    setTesting(id);
    try {
      await api.testAccount(id);
      onChanged();
    } catch (e: any) {
      setMsg(e.message);
    } finally {
      setTesting(null);
    }
  };

  const toggle = async (a: Account) => {
    if (a.connected) await api.disconnectAccount(a.id);
    else await api.reconnectAccount(a.id);
    onChanged();
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="text-sm text-slate-400">
          Only accounts that are actually connected to Publora are shown here.
          {mock && <span className="ml-2 text-amber-400">Publora is in <b>mock mode</b> — accounts are simulated, no real publishing occurs.</span>}
        </div>
        <button
          onClick={refresh}
          disabled={busy}
          className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm flex items-center gap-2"
        >
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
          Refresh accounts
        </button>
      </div>

      {msg && <div className="text-sm text-rose-400">{msg}</div>}

      <div className="grid sm:grid-cols-2 gap-4">
        {accounts.length === 0 ? (
          <div className="col-span-full rounded-xl border border-dashed border-slate-700 p-8 text-center text-slate-500 text-sm">
            <Plus className="w-6 h-6 mx-auto mb-2 text-slate-600" />
            No accounts discovered. Set <code>PUBLORA_API_KEY</code> (or <code>PUBLORA_MOCK=true</code>) and refresh.
          </div>
        ) : (
          accounts.map((a) => (
            <div key={a.id} className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5">
              <div className="flex items-center gap-4">
                <div className="w-11 h-11 rounded-xl bg-slate-800 flex items-center justify-center">
                  {a.platform === 'instagram' ? <Instagram className="w-5 h-5 text-fuchsia-400" /> : <Youtube className="w-5 h-5 text-red-400" />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">{a.name || a.handle}</div>
                  <div className="text-xs text-slate-500">{a.handle} · {a.platform}</div>
                </div>
                <span className={`flex items-center gap-1 text-xs px-2 py-1 rounded ${
                  a.connected ? 'bg-emerald-500/15 text-emerald-400' : 'bg-rose-500/15 text-rose-400'
                }`}>
                  {a.connected ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                  {a.connected ? 'Connected' : 'Disconnected'}
                </span>
              </div>
              <div className="flex gap-2 mt-4">
                <button
                  onClick={() => test(a.id)}
                  disabled={testing === a.id}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm flex items-center gap-1.5"
                >
                  {testing === a.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                  Test connection
                </button>
                <button
                  onClick={() => toggle(a)}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm"
                >
                  {a.connected ? 'Disconnect' : 'Reconnect'}
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
