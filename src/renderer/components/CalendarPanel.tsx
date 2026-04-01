import React, { useState, useEffect, useCallback, useRef } from 'react';

interface CalEvent {
  id: string;
  title: string;
  start: string;
  end: string;
  location: string | null;
  meetingLink: string | null;
  allDay: boolean;
  calendarId: string;
  calendarName: string | null;
}

type ViewMode = 'month' | '14day' | 'week' | 'day';

/* ── Date helpers (vanilla JS only) ── */
const startOfDay  = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const startOfWeek = (d: Date) => { const s = startOfDay(d); s.setDate(s.getDate() - s.getDay()); return s; };
const startOfMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1);
const addDays     = (d: Date, n: number) => { const r = new Date(d); r.setDate(r.getDate() + n); return r; };
const sameDay     = (a: Date, b: Date) => a.toDateString() === b.toDateString();
const isToday     = (d: Date) => sameDay(d, new Date());
const isPast      = (iso: string) => new Date(iso) < new Date();

const fmtTime = (iso: string) =>
  new Date(iso).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });

const fmtDayHeader = (d: Date) =>
  d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

const fmtDayShort = (d: Date) =>
  d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

const isOwnCalendar = (calId: string) =>
  calId === 'primary' || calId.includes('wolfbroadcast') || calId.includes('google.com_') || calId.includes('@gmail.com');

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/* ── Quick-add modal ── */
const QuickAddModal: React.FC<{
  defaultDate?: string;
  defaultTime?: string;
  onSave: (opts: { title: string; start: string; end: string; description?: string }) => void;
  onClose: () => void;
}> = ({ defaultDate, defaultTime, onSave, onClose }) => {
  const today = new Date().toISOString().substring(0, 10);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(defaultDate || today);
  const [startTime, setStartTime] = useState(defaultTime || '09:00');
  const [endTime, setEndTime] = useState(() => {
    const h = parseInt(defaultTime || '09', 10);
    return `${String(h + 1).padStart(2, '0')}:00`;
  });
  const [desc, setDesc] = useState('');

  const handleSave = () => {
    if (!title.trim()) return;
    const start = `${date}T${startTime}:00`;
    const end = `${date}T${endTime}:00`;
    onSave({ title, start, end, description: desc || undefined });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm" onClick={onClose}>
      <div
        className="w-96 rounded-xl p-6 flex flex-col gap-4 border-2 border-urgent-amber/60"
        style={{ background: 'rgba(20,19,23,0.95)', backdropFilter: 'blur(16px)', boxShadow: '0 0 24px rgba(245,158,11,0.2)' }}
        onClick={e => e.stopPropagation()}
      >
        <div className="flex justify-between items-center">
          <p className="font-mono text-xs text-urgent-amber font-bold uppercase tracking-widest">New Event</p>
          <button onClick={onClose} className="text-on-surface-variant hover:text-on-surface">
            <span className="material-symbols-outlined text-sm">close</span>
          </button>
        </div>
        <input value={title} onChange={e => setTitle(e.target.value)} placeholder="Event title"
          className="bg-surface-container rounded-lg px-4 py-2 text-sm text-on-surface outline-none border border-outline focus:border-urgent-amber" />
        <input type="date" value={date} onChange={e => setDate(e.target.value)}
          className="bg-surface-container rounded-lg px-4 py-2 text-sm text-on-surface outline-none border border-outline focus:border-urgent-amber" />
        <div className="flex gap-3">
          <input type="time" value={startTime} onChange={e => setStartTime(e.target.value)}
            className="flex-1 bg-surface-container rounded-lg px-4 py-2 text-sm text-on-surface outline-none border border-outline focus:border-urgent-amber" />
          <span className="self-center text-on-surface-variant">→</span>
          <input type="time" value={endTime} onChange={e => setEndTime(e.target.value)}
            className="flex-1 bg-surface-container rounded-lg px-4 py-2 text-sm text-on-surface outline-none border border-outline focus:border-urgent-amber" />
        </div>
        <textarea value={desc} onChange={e => setDesc(e.target.value)} placeholder="Description (optional)" rows={2}
          className="bg-surface-container rounded-lg px-4 py-2 text-sm text-on-surface outline-none border border-outline focus:border-urgent-amber resize-none" />
        <button onClick={handleSave}
          className="flex items-center justify-center gap-2 px-5 py-2 rounded-lg bg-urgent-amber/90 hover:bg-urgent-amber text-on-primary font-mono font-bold text-sm uppercase">
          <span className="material-symbols-outlined text-sm">add</span> Save Event
        </button>
      </div>
    </div>
  );
};

/* ── Event card (shared across views) ── */
const EventCard: React.FC<{
  event: CalEvent;
  compact?: boolean;
  onDelete?: (e: CalEvent) => void;
}> = ({ event, compact, onDelete }) => {
  const [confirming, setConfirming] = useState(false);
  const past = isPast(event.end);
  const canDelete = isOwnCalendar(event.calendarId);

  return (
    <div className={`rounded-lg border-l-4 px-3 py-2 flex flex-col gap-0.5 transition-all ${
      past
        ? 'bg-surface-container border-l-outline/40 opacity-60'
        : 'bg-surface-container-high border-l-urgent-amber/70'
    }`} style={!past ? { boxShadow: '0 0 6px rgba(245,158,11,0.1)' } : undefined}>
      <div className="flex items-start justify-between gap-2">
        <p className={`font-bold leading-snug ${compact ? 'text-xs' : 'text-sm'} ${past ? 'text-on-surface-variant' : 'text-on-surface'}`}>
          {event.title}
        </p>
        <div className="flex items-center gap-1 flex-shrink-0">
          {event.meetingLink && !past && (
            <button onClick={() => window.lighthaus?.shell?.openExternal(event.meetingLink!)}
              className="flex items-center gap-1 px-2 py-0.5 rounded bg-primary/15 hover:bg-primary/30 border border-primary/30 transition-all">
              <span className="material-symbols-outlined text-primary" style={{ fontSize: 12 }}>videocam</span>
              <span className="font-mono text-xs text-primary font-bold">Join</span>
            </button>
          )}
          {canDelete && onDelete && !confirming && (
            <button onClick={() => setConfirming(true)} className="text-on-surface-variant hover:text-error transition-all opacity-0 group-hover:opacity-100">
              <span className="material-symbols-outlined" style={{ fontSize: 14 }}>delete</span>
            </button>
          )}
          {confirming && (
            <button onClick={() => { onDelete?.(event); setConfirming(false); }}
              className="font-mono text-xs text-error font-bold hover:underline">Sure?</button>
          )}
        </div>
      </div>
      {!event.allDay && (
        <p className={`font-mono text-xs ${past ? 'text-on-surface-variant/60' : 'text-primary'}`}>
          {fmtTime(event.start)} → {fmtTime(event.end)}
        </p>
      )}
      {event.allDay && <p className="font-mono text-xs text-tertiary">All day</p>}
      {event.location && !compact && (
        <p className="font-mono text-xs text-on-surface-variant truncate">📍 {event.location}</p>
      )}
      {event.calendarName && event.calendarId !== 'primary' && (
        <span className="inline-block w-fit px-1.5 py-0.5 rounded font-mono text-xs bg-tertiary/10 text-tertiary mt-0.5">
          {event.calendarName}
        </span>
      )}
    </div>
  );
};

/* ── Month View ── */
const MonthView: React.FC<{
  anchor: Date;
  events: CalEvent[];
  onDayClick: (d: Date) => void;
  onDelete: (e: CalEvent) => void;
}> = ({ anchor, events, onDayClick, onDelete }) => {
  const first = startOfMonth(anchor);
  const gridStart = startOfWeek(first);
  const days: Date[] = [];
  for (let i = 0; i < 42; i++) days.push(addDays(gridStart, i));
  // Only show 5 rows if last row is entirely next month
  const lastRow = days.slice(35);
  const showSixRows = lastRow.some(d => d.getMonth() === anchor.getMonth());
  const visibleDays = showSixRows ? days : days.slice(0, 35);

  const eventsOnDay = (d: Date) => events.filter(e => sameDay(new Date(e.start), d));

  return (
    <div className="border-2 border-urgent-amber/30 rounded-xl overflow-hidden" style={{ boxShadow: '0 0 16px rgba(245,158,11,0.08)' }}>
      <div className="grid grid-cols-7">
        {WEEKDAYS.map(w => (
          <div key={w} className="py-2 text-center font-mono text-xs font-bold text-on-surface-variant uppercase tracking-widest border-b border-outline-variant/30">
            {w}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {visibleDays.map((d, i) => {
          const isCurrentMonth = d.getMonth() === anchor.getMonth();
          const today = isToday(d);
          const dayEvents = eventsOnDay(d);
          const hasEvents = dayEvents.length > 0;
          return (
            <div
              key={i}
              onClick={() => onDayClick(d)}
              className={`min-h-[90px] p-1.5 border-b border-r border-outline-variant/20 cursor-pointer transition-all hover:bg-surface-container ${
                !isCurrentMonth ? 'opacity-40' : ''
              } ${hasEvents ? 'border-l-2 border-l-urgent-amber/40' : ''}`}
            >
              <div className="flex justify-between items-center mb-1">
                <span className={`text-xs font-bold w-6 h-6 flex items-center justify-center rounded-full ${
                  today ? 'bg-urgent-amber text-on-primary' : 'text-on-surface'
                }`}>
                  {d.getDate()}
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                {dayEvents.slice(0, 2).map(e => (
                  <div key={e.id} className="text-xs truncate px-1 py-0.5 rounded bg-surface-container-high text-on-surface">
                    {!e.allDay && <span className="text-primary font-mono mr-1">{fmtTime(e.start)}</span>}
                    {e.title}
                  </div>
                ))}
                {dayEvents.length > 2 && (
                  <span className="text-xs text-urgent-amber font-mono font-bold px-1">+{dayEvents.length - 2} more</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

/* ── 14 Day View ── */
const FourteenDayView: React.FC<{
  anchor: Date;
  events: CalEvent[];
  onAddForDate: (d: Date) => void;
  onDelete: (e: CalEvent) => void;
}> = ({ anchor, events, onAddForDate, onDelete }) => {
  const days: Date[] = [];
  for (let i = 0; i < 14; i++) days.push(addDays(anchor, i));

  const eventsOnDay = (d: Date) => events.filter(e => sameDay(new Date(e.start), d));

  return (
    <div className="flex flex-col gap-3">
      {days.map(d => {
        const today = isToday(d);
        const dayEvents = eventsOnDay(d);
        return (
          <div key={d.toISOString()} className={`rounded-xl p-4 border-2 transition-all ${
            today ? 'border-urgent-amber/60' : 'border-outline-variant/20'
          }`} style={today ? { boxShadow: '0 0 14px rgba(245,158,11,0.2)' } : undefined}>
            <div className="flex justify-between items-center mb-2">
              <span className={`font-mono text-xs font-bold uppercase tracking-widest ${today ? 'text-urgent-amber' : 'text-on-surface-variant'}`}>
                {fmtDayShort(d)} {today && '— Today'}
              </span>
              <button onClick={() => onAddForDate(d)}
                className="text-urgent-amber hover:text-on-surface transition-all">
                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>add</span>
              </button>
            </div>
            {dayEvents.length === 0 ? (
              <p className="font-mono text-xs text-on-surface-variant/50 pl-2">— free —</p>
            ) : (
              <div className="flex flex-col gap-2">
                {dayEvents.map(e => <EventCard key={e.id} event={e} compact onDelete={onDelete} />)}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};

/* ── Week View ── */
const WeekView: React.FC<{
  anchor: Date;
  events: CalEvent[];
  onSlotClick: (d: Date, hour: number) => void;
  onDelete: (e: CalEvent) => void;
}> = ({ anchor, events, onSlotClick, onDelete }) => {
  const ws = startOfWeek(anchor);
  const days = Array.from({ length: 7 }, (_, i) => addDays(ws, i));
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 7 * 48, behavior: 'smooth' });
  }, []);

  const eventsOnDay = (d: Date) => events.filter(e => sameDay(new Date(e.start), d));

  return (
    <div className="border-2 border-urgent-amber/30 rounded-xl overflow-hidden" style={{ boxShadow: '0 0 16px rgba(245,158,11,0.08)' }}>
      {/* Day headers */}
      <div className="grid grid-cols-8 border-b border-outline-variant/30">
        <div className="w-14" />
        {days.map(d => {
          const today = isToday(d);
          return (
            <div key={d.toISOString()} className={`py-2 text-center border-l border-outline-variant/20 ${today ? 'bg-urgent-amber/5' : ''}`}>
              <p className={`font-mono text-xs font-bold uppercase ${today ? 'text-urgent-amber' : 'text-on-surface-variant'}`}>
                {d.toLocaleDateString('en-US', { weekday: 'short' })}
              </p>
              <p className={`font-heading text-lg font-bold ${today ? 'text-urgent-amber' : 'text-on-surface'}`}>
                {d.getDate()}
              </p>
            </div>
          );
        })}
      </div>
      {/* Time grid */}
      <div ref={scrollRef} className="overflow-y-auto" style={{ maxHeight: 'calc(100vh - 220px)' }}>
        {HOURS.map(h => (
          <div key={h} className="grid grid-cols-8 border-b border-outline-variant/10" style={{ height: 48 }}>
            <div className="w-14 flex items-start justify-end pr-2 pt-0.5">
              <span className="font-mono text-xs text-on-surface-variant/60">{String(h).padStart(2, '0')}:00</span>
            </div>
            {days.map(d => {
              const today = isToday(d);
              const hourEvents = eventsOnDay(d).filter(e => {
                if (e.allDay) return h === 0;
                const eH = new Date(e.start).getHours();
                return eH === h;
              });
              return (
                <div
                  key={d.toISOString() + h}
                  onClick={() => onSlotClick(d, h)}
                  className={`border-l border-outline-variant/10 p-0.5 cursor-pointer hover:bg-surface-container/50 transition-all ${today ? 'bg-urgent-amber/5' : ''}`}
                >
                  {hourEvents.map(e => (
                    <EventCard key={e.id} event={e} compact onDelete={onDelete} />
                  ))}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
};

/* ── Day View ── */
const DayView: React.FC<{
  anchor: Date;
  events: CalEvent[];
  onSlotClick: (hour: number) => void;
  onDelete: (e: CalEvent) => void;
}> = ({ anchor, events, onSlotClick, onDelete }) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const now = new Date();
  const currentHour = now.getHours();
  const currentMin = now.getMinutes();
  const dayEvents = events.filter(e => sameDay(new Date(e.start), anchor));
  const allDayEvents = dayEvents.filter(e => e.allDay);
  const timedEvents = dayEvents.filter(e => !e.allDay);
  const todayView = isToday(anchor);

  useEffect(() => {
    const scrollTo = Math.max(0, currentHour - 1) * 60;
    scrollRef.current?.scrollTo({ top: scrollTo, behavior: 'smooth' });
  }, [anchor]);

  return (
    <div className="flex flex-col gap-3">
      {allDayEvents.length > 0 && (
        <div className="flex flex-col gap-2 p-3 rounded-xl border-2 border-urgent-amber/30">
          <p className="font-mono text-xs text-tertiary font-bold uppercase tracking-widest">All Day</p>
          {allDayEvents.map(e => <EventCard key={e.id} event={e} onDelete={onDelete} />)}
        </div>
      )}
      <div className="border-2 border-urgent-amber/30 rounded-xl overflow-hidden" style={{ boxShadow: '0 0 16px rgba(245,158,11,0.08)' }}>
        <div ref={scrollRef} className="overflow-y-auto relative" style={{ maxHeight: 'calc(100vh - 220px)' }}>
          {/* Current time indicator */}
          {todayView && (
            <div className="absolute left-0 right-0 z-10 pointer-events-none"
              style={{ top: currentHour * 60 + currentMin }}>
              <div className="flex items-center">
                <div className="w-2 h-2 rounded-full bg-urgent-amber" style={{ boxShadow: '0 0 6px rgba(245,158,11,0.6)' }} />
                <div className="flex-1 h-px bg-urgent-amber" />
              </div>
            </div>
          )}
          {HOURS.map(h => (
            <div key={h} className="flex border-b border-outline-variant/10 cursor-pointer hover:bg-surface-container/30 transition-all"
              style={{ height: 60 }} onClick={() => onSlotClick(h)}>
              <div className="w-16 flex-shrink-0 flex items-start justify-end pr-3 pt-1">
                <span className="font-mono text-xs text-on-surface-variant/60">{String(h).padStart(2, '0')}:00</span>
              </div>
              <div className="flex-1 p-1 flex flex-col gap-1">
                {timedEvents.filter(e => new Date(e.start).getHours() === h).map(e => (
                  <EventCard key={e.id} event={e} onDelete={onDelete} />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

/* ── Main CalendarPanel ── */
const CalendarPanel: React.FC = () => {
  const [events, setEvents] = useState<CalEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [view, setView] = useState<ViewMode>('month');
  const [anchor, setAnchor] = useState<Date>(startOfDay(new Date()));
  const [showAdd, setShowAdd] = useState(false);
  const [addDefaults, setAddDefaults] = useState<{ date?: string; time?: string }>({});

  const loadEvents = useCallback(async (days: number) => {
    if (!window.lighthaus) return;
    setLoading(true);
    setError(false);
    try {
      const data = await window.lighthaus.calendar.getUpcoming(days);
      setEvents(data || []);
      if (!data?.length) setError(true);
    } catch { setError(true); }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadEvents(view === 'day' ? 2 : view === 'week' ? 14 : view === '14day' ? 30 : 45);
  }, [view, loadEvents]);

  const nav = (dir: -1 | 1) => {
    if (view === 'day') setAnchor(d => addDays(d, dir));
    if (view === 'week') setAnchor(d => addDays(d, dir * 7));
    if (view === '14day') setAnchor(d => addDays(d, dir * 14));
    if (view === 'month') setAnchor(d => new Date(d.getFullYear(), d.getMonth() + dir, 1));
  };

  const goToday = () => setAnchor(startOfDay(new Date()));

  const periodLabel = () => {
    if (view === 'day') return fmtDayHeader(anchor);
    if (view === 'week') {
      const ws = startOfWeek(anchor);
      return `Week of ${fmtDayShort(ws)}`;
    }
    if (view === '14day') {
      const end = addDays(anchor, 13);
      return `${anchor.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – ${end.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`;
    }
    return anchor.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  };

  const handleAddEvent = async (opts: { title: string; start: string; end: string; description?: string }) => {
    if (!window.lighthaus) return;
    const result = await window.lighthaus.calendar.createEvent(opts);
    if (result?.success && result.event) {
      setEvents(prev => [...prev, result.event].sort((a: CalEvent, b: CalEvent) => new Date(a.start).getTime() - new Date(b.start).getTime()));
    }
    setShowAdd(false);
  };

  const handleDelete = async (event: CalEvent) => {
    if (!window.lighthaus) return;
    const result = await window.lighthaus.calendar.deleteEvent(event.calendarId, event.id);
    if (result.success) {
      setEvents(prev => prev.filter(e => e.id !== event.id));
    }
  };

  const openAddForDate = (d: Date) => {
    setAddDefaults({ date: d.toISOString().substring(0, 10) });
    setShowAdd(true);
  };

  const openAddForSlot = (d: Date, hour: number) => {
    setAddDefaults({
      date: d.toISOString().substring(0, 10),
      time: `${String(hour).padStart(2, '0')}:00`,
    });
    setShowAdd(true);
  };

  const switchToDay = (d: Date) => {
    setAnchor(startOfDay(d));
    setView('day');
  };

  const VIEW_BTNS: { id: ViewMode; label: string }[] = [
    { id: 'month', label: 'Month' },
    { id: '14day', label: '14 Day' },
    { id: 'week', label: 'Week' },
    { id: 'day', label: 'Day' },
  ];

  return (
    <section className="flex flex-col gap-4 h-full">
      {/* Header bar */}
      <div className="flex justify-between items-center flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <h2 className="font-heading text-3xl font-bold text-on-surface">Calendar</h2>
          <p className="font-mono text-sm font-bold text-urgent-amber">{periodLabel()}</p>
        </div>
        <div className="flex items-center gap-3">
          {/* View toggles */}
          <div className="flex gap-1 border-2 border-urgent-amber/40 rounded-lg p-0.5" style={{ boxShadow: '0 0 8px rgba(245,158,11,0.1)' }}>
            {VIEW_BTNS.map(v => (
              <button key={v.id} onClick={() => setView(v.id)}
                className={`px-3 py-1 rounded font-mono text-xs font-bold uppercase transition-all ${
                  view === v.id
                    ? 'bg-urgent-amber text-on-primary'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}>
                {v.label}
              </button>
            ))}
          </div>
          {/* Navigation */}
          <div className="flex items-center gap-1">
            <button onClick={() => nav(-1)} className="p-1 rounded hover:bg-surface-container transition-all">
              <span className="material-symbols-outlined text-on-surface-variant">chevron_left</span>
            </button>
            <button onClick={goToday}
              className="px-3 py-1 rounded font-mono text-xs font-bold uppercase text-urgent-amber border border-urgent-amber/40 hover:bg-urgent-amber/10 transition-all">
              Today
            </button>
            <button onClick={() => nav(1)} className="p-1 rounded hover:bg-surface-container transition-all">
              <span className="material-symbols-outlined text-on-surface-variant">chevron_right</span>
            </button>
          </div>
          {/* Add event */}
          <button onClick={() => { setAddDefaults({}); setShowAdd(true); }}
            className="flex items-center gap-1 px-3 py-1.5 rounded-lg border-2 border-urgent-amber/50 text-urgent-amber hover:bg-urgent-amber/10 transition-all"
            style={{ boxShadow: '0 0 8px rgba(245,158,11,0.15)' }}>
            <span className="material-symbols-outlined text-sm">add</span>
            <span className="font-mono text-xs font-bold uppercase">Add Event</span>
          </button>
        </div>
      </div>

      {/* Loading / error */}
      {loading && <p className="font-mono text-sm text-on-surface-variant">Loading calendar...</p>}
      {error && !loading && <p className="font-mono text-sm text-on-surface-variant">Connect Google Calendar in Settings to see events.</p>}

      {/* Views */}
      {!loading && !error && (
        <>
          {view === 'month' && <MonthView anchor={anchor} events={events} onDayClick={switchToDay} onDelete={handleDelete} />}
          {view === '14day' && <FourteenDayView anchor={anchor} events={events} onAddForDate={openAddForDate} onDelete={handleDelete} />}
          {view === 'week' && <WeekView anchor={anchor} events={events} onSlotClick={(d, h) => openAddForSlot(d, h)} onDelete={handleDelete} />}
          {view === 'day' && <DayView anchor={anchor} events={events} onSlotClick={(h) => openAddForSlot(anchor, h)} onDelete={handleDelete} />}
        </>
      )}

      {/* Quick add modal */}
      {showAdd && (
        <QuickAddModal
          defaultDate={addDefaults.date}
          defaultTime={addDefaults.time}
          onSave={handleAddEvent}
          onClose={() => setShowAdd(false)}
        />
      )}
    </section>
  );
};

export default CalendarPanel;
