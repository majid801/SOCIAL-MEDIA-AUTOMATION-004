import { useState, useRef } from 'react';
import { Trash2, Upload, Image as ImageIcon, Video, Music, Loader2 } from 'lucide-react';
import { api, type MediaItem } from '../api';

export function MediaPanel({ media, onChanged }: { media: MediaItem[]; onChanged: () => void }) {
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const upload = async (files: FileList | null) => {
    if (!files || !files.length) return;
    setUploading(true);
    setMsg('');
    try {
      await api.uploadMedia(Array.from(files));
      onChanged();
    } catch (e: any) {
      setMsg(e.message);
    } finally {
      setUploading(false);
    }
  };

  const remove = async (m: MediaItem) => {
    await api.deleteMedia(m.id);
    onChanged();
  };

  const icon = (type: string) => {
    if (type === 'image') return <ImageIcon className="w-4 h-4 text-sky-400" />;
    if (type === 'video') return <Video className="w-4 h-4 text-fuchsia-400" />;
    return <Music className="w-4 h-4 text-emerald-400" />;
  };

  return (
    <div className="space-y-5 max-w-6xl">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <p className="text-sm text-slate-400">{media.length} media items stored locally in the library.</p>
        <label className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm flex items-center gap-2 cursor-pointer">
          {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
          Upload files
          <input ref={inputRef} type="file" multiple accept="image/*,video/*,audio/*"
            className="hidden" onChange={(e) => upload(e.target.files)} />
        </label>
      </div>
      {msg && <div className="text-sm text-rose-400">{msg}</div>}

      {media.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-700 p-10 text-center text-slate-500 text-sm">
          <Upload className="w-6 h-6 mx-auto mb-2 text-slate-600" />
          No media yet. Generate content or upload files to populate your library.
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {media.map((m) => (
            <div key={m.id} className="rounded-2xl border border-slate-800 bg-slate-900/50 overflow-hidden group">
              <div className="aspect-square bg-slate-950 flex items-center justify-center">
                {m.type === 'image' && <img src={m.url} alt={m.filename} className="w-full h-full object-cover" />}
                {m.type === 'video' && <video src={m.url} className="w-full h-full object-cover" muted />}
                {m.type === 'audio' && (
                  <div className="text-center p-4">
                    {icon(m.type)}
                    <audio src={m.url} controls className="w-full mt-3" />
                  </div>
                )}
              </div>
              <div className="p-3">
                <div className="flex items-center gap-1.5 text-xs text-slate-400">
                  {icon(m.type)} {m.type}
                </div>
                <div className="text-xs text-slate-300 truncate mt-1">{m.filename}</div>
                {m.prompt && <div className="text-[11px] text-slate-500 truncate mt-0.5">{m.prompt}</div>}
                <button
                  onClick={() => remove(m)}
                  className="mt-2 w-full py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 text-xs flex items-center justify-center gap-1"
                >
                  <Trash2 className="w-3 h-3" /> Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
