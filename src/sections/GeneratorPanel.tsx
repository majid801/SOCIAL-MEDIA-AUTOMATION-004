import { useState } from 'react';
import { Wand2, Loader2, Image as ImageIcon, Mic, Music, Video, Sparkles } from 'lucide-react';
import { api, type MediaItem } from '../api';

type GenTab = 'image' | 'voiceover' | 'audio' | 'video' | 'reels';

export function GeneratorPanel({ onMediaReady }: { onMediaReady: () => void }) {
  const [tab, setTab] = useState<GenTab>('image');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<MediaItem | null>(null);

  // image
  const [imgPrompt, setImgPrompt] = useState('A serene mountain landscape at sunrise, cinematic');
  const [aspect, setAspect] = useState('1:1');
  // voiceover
  const [voText, setVoText] = useState('Welcome to AI Media Studio, where your ideas come to life.');
  // audio
  const [genre, setGenre] = useState('cinematic');
  const [duration, setDuration] = useState(5);
  // video
  const [vidPrompt, setVidPrompt] = useState('A drone flying over a futuristic city skyline');
  const [vidRatio, setVidRatio] = useState('16:9');
  // reels
  const [reelTopic, setReelTopic] = useState('AI news');

  const gen = async () => {
    setBusy(true);
    setError('');
    setResult(null);
    try {
      let r: any;
      if (tab === 'image') r = await api.generateImage(imgPrompt, aspect);
      else if (tab === 'voiceover') r = await api.generateVoiceover(voText);
      else if (tab === 'audio') r = await api.generateAudio(genre, duration);
      else if (tab === 'video') r = await api.generateTextToVideo(vidPrompt, duration, vidRatio);
      else r = await api.generateReels(reelTopic);
      setResult(r.media || r.media?.[0] || null);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const tabs: { id: GenTab; label: string; icon: any }[] = [
    { id: 'image', label: 'Image', icon: ImageIcon },
    { id: 'reels', label: 'Reels / Shorts', icon: Video },
    { id: 'video', label: 'Text-to-Video', icon: Video },
    { id: 'voiceover', label: 'Voiceover', icon: Mic },
    { id: 'audio', label: 'Audio', icon: Music },
  ];

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5">
        <div className="flex items-center gap-2 text-indigo-300 font-semibold mb-4">
          <Wand2 className="w-5 h-5" /> Content Generator
        </div>
        <div className="flex flex-wrap gap-2 mb-4">
          {tabs.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => { setTab(t.id); setResult(null); setError(''); }}
                className={`px-3 py-1.5 rounded-lg text-sm flex items-center gap-1.5 ${
                  tab === t.id ? 'bg-indigo-500 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                <Icon className="w-3.5 h-3.5" /> {t.label}
              </button>
            );
          })}
        </div>

        {tab === 'image' && (
          <div className="space-y-3">
            <textarea value={imgPrompt} onChange={(e) => setImgPrompt(e.target.value)} rows={2}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg p-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
              placeholder="Describe the image..." />
            <div className="flex gap-2">
              {['1:1', '9:16', '16:9', '4:5'].map((r) => (
                <button key={r} onClick={() => setAspect(r)} className={`px-3 py-1.5 rounded-lg text-xs ${aspect === r ? 'bg-indigo-500' : 'bg-slate-800'}`}>{r}</button>
              ))}
            </div>
          </div>
        )}

        {tab === 'voiceover' && (
          <textarea value={voText} onChange={(e) => setVoText(e.target.value)} rows={3}
            className="w-full bg-slate-950 border border-slate-700 rounded-lg p-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
            placeholder="Text to speak..." />
        )}

        {tab === 'audio' && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-slate-400">Genre</label>
              <select value={genre} onChange={(e) => setGenre(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-sm">
                {['cinematic', 'ambient', 'cyberpunk', 'upbeat', 'lofi'].map((g) => <option key={g}>{g}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-400">Duration (s)</label>
              <input type="number" value={duration} onChange={(e) => setDuration(Number(e.target.value))}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-sm" />
            </div>
          </div>
        )}

        {tab === 'video' && (
          <div className="space-y-3">
            <textarea value={vidPrompt} onChange={(e) => setVidPrompt(e.target.value)} rows={2}
              className="w-full bg-slate-950 border border-slate-700 rounded-lg p-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
              placeholder="Describe the video..." />
            <div className="flex gap-2 items-center">
              <span className="text-xs text-slate-400">Ratio:</span>
              {['16:9', '9:16', '1:1'].map((r) => (
                <button key={r} onClick={() => setVidRatio(r)} className={`px-3 py-1.5 rounded-lg text-xs ${vidRatio === r ? 'bg-indigo-500' : 'bg-slate-800'}`}>{r}</button>
              ))}
            </div>
          </div>
        )}

        {tab === 'reels' && (
          <input value={reelTopic} onChange={(e) => setReelTopic(e.target.value)}
            className="w-full bg-slate-950 border border-slate-700 rounded-lg p-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
            placeholder="Topic for Reel / Short..." />
        )}

        <button onClick={gen} disabled={busy}
          className="mt-4 px-5 py-2.5 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-sm font-semibold disabled:opacity-50 flex items-center gap-2">
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />} Generate
        </button>
        {error && <div className="mt-2 text-sm text-rose-400">{error}</div>}
      </div>

      {result && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5 animate-fade-in">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold">Generated Media</h3>
            <button onClick={onMediaReady} className="text-xs text-indigo-400 hover:text-indigo-300">Open library →</button>
          </div>
          {result.type === 'image' && (
            <img src={result.url} alt={result.prompt || 'generated'} className="rounded-lg max-w-md" />
          )}
          {result.type === 'video' && (
            <video src={result.url} controls className="rounded-lg max-w-md" />
          )}
          {result.type === 'audio' && (
            <audio src={result.url} controls className="w-full" />
          )}
          <div className="text-xs text-slate-500 mt-3">
            {result.filename} · {result.model || 'generated'} · {new Date(result.createdAt).toLocaleString()}
          </div>
          {result.prompt && <div className="text-xs text-slate-400 mt-1">{result.prompt}</div>}
        </div>
      )}
    </div>
  );
}
