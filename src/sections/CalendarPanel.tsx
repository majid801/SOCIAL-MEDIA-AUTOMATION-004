import { useState, useEffect } from 'react';
import { ChevronLeft, ChevronRight, Clock } from 'lucide-react';
import { api, type Post } from '../api';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function CalendarPanel() {
  const [cursor, setCursor] = useState(new Date());
  const [posts, setPosts] = useState<Post[]>([]);

  const month = cursor.getMonth();
  const year = cursor.getFullYear();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const rangeStart = new Date(year, month, 1).toISOString();
  const rangeEnd = new Date(year, month + 1, daysInMonth).toISOString();

  useEffect(() => {
    api.calendarRange(rangeStart, rangeEnd).then((r) => setPosts(r.posts)).catch(() => {});
  }, [cursor]);

  const postsByDay: Record<number, Post[]> = {};
  posts.forEach((p) => {
    if (!p.scheduledTime) return;
    const d = new Date(p.scheduledTime);
    if (d.getMonth() === month && d.getFullYear() === year) {
      const day = d.getDate();
      (postsByDay[day] ||= []).push(p);
    }
  });

  const cells: (number | null)[] = [];
  for (let i = 0; i < firstDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  const shift = (delta: number) => {
    setCursor(new Date(year, month + delta, 1));
  };

  return (
    <div className="space-y-5 max-w-5xl">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold">{cursor.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h3>
        <div className="flex gap-2">
          <button onClick={() => shift(-1)} className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700">
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button onClick={() => shift(1)} className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700">
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-4">
        <div className="grid grid-cols-7 gap-1 mb-2">
          {WEEKDAYS.map((d) => (
            <div key={d} className="text-center text-xs font-medium text-slate-500 py-1">{d}</div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {cells.map((d, i) => (
            <div key={i} className="aspect-square rounded-lg border border-slate-800 bg-slate-950/40 p-1.5 flex flex-col">
              {d && (
                <>
                  <span className="text-xs text-slate-500">{d}</span>
                  <div className="flex-1 overflow-hidden space-y-1 mt-1">
                    {(postsByDay[d] || []).slice(0, 2).map((p) => (
                      <div key={p.id} className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-300 truncate flex items-center gap-1">
                        <Clock className="w-2.5 h-2.5 shrink-0" />
                        {new Date(p.scheduledTime!).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} {p.platforms.join('/')}
                      </div>
                    ))}
                    {(postsByDay[d] || []).length > 2 && (
                      <div className="text-[10px] text-slate-500 px-1">+{(postsByDay[d] || []).length - 2} more</div>
                    )}
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      </div>
      <div className="text-xs text-slate-500">
        Shows posts scheduled in the selected month. {posts.length} scheduled post(s) in this range.
      </div>
    </div>
  );
}
