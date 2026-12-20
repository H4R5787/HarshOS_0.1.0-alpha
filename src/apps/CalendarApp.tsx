import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { playSystemChime } from '../os/sound';

interface CalendarAppProps {
  volume: number;
  onNotify: (title: string, message: string) => void;
}

interface CalEvent {
  id: string;
  dateKey: string;
  title: string;
}

const EVENTS_KEY = 'harshos_calendar_events_v1';

export const CalendarApp: React.FC<CalendarAppProps> = ({ volume, onNotify }) => {
  const [tab, setTab] = useState<'calendar' | 'clock' | 'stopwatch' | 'timer'>('calendar');
  const [now, setNow] = useState(() => new Date());
  const [viewDate, setViewDate] = useState(() => new Date());
  const [selectedDay, setSelectedDay] = useState(() => new Date().getDate());
  const [eventInput, setEventInput] = useState('');
  const [events, setEvents] = useState<CalEvent[]>(() => {
    try {
      return JSON.parse(window.localStorage.getItem(EVENTS_KEY) || '[]');
    } catch {
      return [];
    }
  });

  // Stopwatch
  const [swRunning, setSwRunning] = useState(false);
  const [swMs, setSwMs] = useState(0);
  const [laps, setLaps] = useState<number[]>([]);

  // Timer
  const [timerSec, setTimerSec] = useState(60);
  const [timerRunning, setTimerRunning] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!swRunning) return;
    const start = Date.now() - swMs;
    const id = window.setInterval(() => setSwMs(Date.now() - start), 50);
    return () => window.clearInterval(id);
  }, [swRunning]);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setTimerSec((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          playSystemChime(volume, 'timer');
          onNotify('Timer finished', 'Countdown reached 00:00.');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, volume, onNotify]);

  const persistEvents = (next: CalEvent[]) => {
    setEvents(next);
    try {
      window.localStorage.setItem(EVENTS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const dateKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(selectedDay).padStart(2, '0')}`;
  const dayEvents = events.filter((e) => e.dateKey === dateKey);

  const addEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventInput.trim()) return;
    persistEvents([...events, { id: String(Date.now()), dateKey, title: eventInput.trim() }]);
    setEventInput('');
  };

  const fmtSw = (ms: number) => {
    const m = Math.floor(ms / 60000);
    const s = Math.floor((ms % 60000) / 1000);
    const d = Math.floor((ms % 1000) / 10);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(d).padStart(2, '0')}`;
  };

  const worldZones = [
    { city: 'Local', zone: Intl.DateTimeFormat().resolvedOptions().timeZone },
    { city: 'UTC', zone: 'UTC' },
    { city: 'London', zone: 'Europe/London' },
    { city: 'Tokyo', zone: 'Asia/Tokyo' },
    { city: 'New York', zone: 'America/New_York' },
  ];

  return (
    <div className="flex flex-col h-full bg-white dark:bg-[#0f141c] text-slate-900 dark:text-slate-100">
      <div className="flex items-center gap-1 px-3 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#121822]">
        {(
          [
            ['calendar', 'Calendar'],
            ['clock', 'World Clock'],
            ['stopwatch', 'Stopwatch'],
            ['timer', 'Timer'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`px-3 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors ${
              tab === id ? 'bg-sky-600 text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="os-scroll flex-1 overflow-y-auto p-4">
        {tab === 'calendar' && (
          <div className="grid grid-cols-1 md:grid-cols-[1fr_230px] gap-4 h-full">
            <div>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold">
                  {viewDate.toLocaleString(undefined, { month: 'long', year: 'numeric' })}
                </h3>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => setViewDate(new Date(year, month - 1, 1))}
                    className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewDate(new Date(year, month + 1, 1))}
                    className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-slate-500 mb-1">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <div key={d}>{d}</div>)}
              </div>
              <div className="grid grid-cols-7 gap-1">
                {Array.from({ length: firstDay }).map((_, i) => <div key={`e-${i}`} />)}
                {Array.from({ length: daysInMonth }, (_, i) => {
                  const day = i + 1;
                  const k = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                  const hasEvent = events.some((ev) => ev.dateKey === k);
                  const isToday = day === now.getDate() && month === now.getMonth() && year === now.getFullYear();
                  const isSel = day === selectedDay;
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => setSelectedDay(day)}
                      className={`h-10 rounded-lg text-xs font-mono tabular-nums flex flex-col items-center justify-center transition-colors cursor-pointer ${
                        isSel
                          ? 'bg-sky-600 text-white font-semibold'
                          : isToday
                          ? 'bg-sky-500/15 text-sky-600 dark:text-sky-400 font-semibold'
                          : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span>{day}</span>
                      {hasEvent && <span className={`text-[9px] leading-none ${isSel ? 'text-white' : 'text-sky-500'}`}>•</span>}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="border-t md:border-t-0 md:border-l border-slate-200 dark:border-slate-800 pt-3 md:pt-0 md:pl-4 flex flex-col gap-3">
              <div className="text-xs font-semibold">Events · {dateKey}</div>
              <form onSubmit={addEvent} className="flex gap-1.5">
                <input
                  type="text"
                  value={eventInput}
                  onChange={(e) => setEventInput(e.target.value)}
                  placeholder="Add event..."
                  className="flex-1 px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-transparent outline-none"
                />
                <button type="submit" className="p-1.5 rounded bg-sky-600 text-white cursor-pointer">
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </form>
              <div className="space-y-1.5 text-xs">
                {dayEvents.length === 0 ? (
                  <div className="text-slate-400">No events for this date.</div>
                ) : (
                  dayEvents.map((ev) => (
                    <div key={ev.id} className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800/80">
                      <span className="truncate">{ev.title}</span>
                      <button
                        type="button"
                        onClick={() => persistEvents(events.filter((x) => x.id !== ev.id))}
                        className="text-rose-500 cursor-pointer ml-2"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {tab === 'clock' && (
          <div className="max-w-md mx-auto space-y-2 divide-y divide-slate-200 dark:divide-slate-800">
            {worldZones.map((w) => (
              <div key={w.city} className="py-3 flex items-center justify-between">
                <div>
                  <div className="font-semibold text-sm">{w.city}</div>
                  <div className="text-xs text-slate-500">{w.zone}</div>
                </div>
                <div className="text-xl font-mono font-semibold tabular-nums">
                  {now.toLocaleTimeString(undefined, { timeZone: w.zone, hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'stopwatch' && (
          <div className="flex flex-col items-center justify-center gap-5 py-8">
            <div className="text-5xl font-mono font-semibold tabular-nums">{fmtSw(swMs)}</div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setSwRunning((r) => !r)}
                className="px-5 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-sm font-medium cursor-pointer"
              >
                {swRunning ? 'Pause' : 'Start'}
              </button>
              <button
                type="button"
                disabled={!swRunning}
                onClick={() => setLaps((prev) => [swMs, ...prev])}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm disabled:opacity-40 cursor-pointer"
              >
                Lap
              </button>
              <button
                type="button"
                onClick={() => { setSwRunning(false); setSwMs(0); setLaps([]); }}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm cursor-pointer"
              >
                Reset
              </button>
            </div>
            {laps.length > 0 && (
              <div className="w-full max-w-xs border-t border-slate-200 dark:border-slate-800 pt-3 space-y-1 text-xs font-mono tabular-nums">
                {laps.map((l, i) => (
                  <div key={i} className="flex justify-between text-slate-500">
                    <span>Lap {laps.length - i}</span>
                    <span>{fmtSw(l)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'timer' && (
          <div className="flex flex-col items-center justify-center gap-5 py-8">
            <div className="text-5xl font-mono font-semibold tabular-nums">
              {String(Math.floor(timerSec / 60)).padStart(2, '0')}:{String(timerSec % 60).padStart(2, '0')}
            </div>
            <div className="flex gap-2">
              {[30, 60, 180, 300].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => { setTimerRunning(false); setTimerSec(s); }}
                  className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700 text-xs font-mono cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  {s >= 60 ? `${s / 60}m` : `${s}s`}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={timerSec === 0}
                onClick={() => setTimerRunning((r) => !r)}
                className="px-5 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-sm font-medium disabled:opacity-40 cursor-pointer"
              >
                {timerRunning ? 'Pause' : 'Start Timer'}
              </button>
              <button
                type="button"
                onClick={() => { setTimerRunning(false); setTimerSec(60); }}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm cursor-pointer"
              >
                Reset
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
