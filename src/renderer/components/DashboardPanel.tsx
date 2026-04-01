import React, { useState, useEffect } from 'react';
import type { PromiseItem } from '../App';

/* ── Types ── */
interface DashboardProps {
  promises: PromiseItem[];
  onSelectPromise: (p: PromiseItem) => void;
  onOpenEmail: () => void;
  onOpenCalendar: () => void;
  onOpenBrain: () => void;
}

interface EmailItem { id: string; subject: string; from: string; snippet: string; unread: boolean; }
interface CalEvent  { id: string; time: string; title: string; upcoming: boolean; meetingLink: string | null; }
interface ProjectItem { id: string; name: string; importance: number; status: string; lastTouched: string; }

function timeAgo(ts: number | null): string {
  if (!ts) return 'Unknown';
  const h = Math.floor((Date.now() - ts) / 3600000);
  if (h < 1) return `${Math.max(1, Math.floor((Date.now() - ts) / 60000))}m ago`;
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

/* ── Widget shell ── */
const Widget: React.FC<{
  title: string;
  badge?: string;
  badgeColor?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  compact?: boolean;
}> = ({ title, badge, badgeColor = 'text-primary', action, children, compact }) => (
  <div className={`flex flex-col rounded-xl min-w-0 bg-surface-container-low border-2 border-urgent-amber/60 shadow-[0_0_18px_rgba(245,158,11,0.25),inset_0_0_12px_rgba(245,158,11,0.04)] hover:border-urgent-amber/90 hover:shadow-[0_0_28px_rgba(245,158,11,0.45),inset_0_0_16px_rgba(245,158,11,0.07)] transition-all ${compact ? 'gap-2 p-4' : 'gap-3 p-5'}`}>
    <div className="flex justify-between items-center min-w-0 gap-2">
      <span className="font-mono text-xs font-bold uppercase tracking-widest text-on-surface-variant truncate">{title}</span>
      <div className="flex items-center gap-2">
        {badge && <span className={`font-mono text-xs font-bold ${badgeColor}`}>{badge}</span>}
        {action}
      </div>
    </div>
    {children}
  </div>
);

/* ── Dashboard ── */
const DashboardPanel: React.FC<DashboardProps> = ({ promises, onSelectPromise, onOpenEmail, onOpenCalendar, onOpenBrain }) => {
  const [emails, setEmails]       = useState<EmailItem[]>([]);
  const [events, setEvents]       = useState<CalEvent[]>([]);
  const [projects, setProjects]   = useState<ProjectItem[]>([]);
  const [briefData, setBriefData] = useState<{ promiseCount: number; ideaCount: number } | null>(null);
  const [loading, setLoading]     = useState(true);
  const [ingestMsg, setIngestMsg] = useState('');

  const dateLabel = new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  const overdue = promises.filter(p => p.overdue);
  const active  = promises.filter(p => !p.overdue);

  useEffect(() => {
    if (!window.lighthaus) { setLoading(false); return; }
    Promise.allSettled([
      window.lighthaus.gmail.getMessages(undefined, 6),
      window.lighthaus.calendar.getToday(),
      window.lighthaus.brain.getProjects('all'),
      window.lighthaus.brain.getTodayBrief(),
    ]).then(([emailRes, calRes, projRes, briefRes]) => {
      if (emailRes.status === 'fulfilled' && emailRes.value?.length) {
        setEmails(emailRes.value.map((m: any) => ({
          id: m.id, subject: m.subject || '(no subject)',
          from: m.from?.replace(/<[^>]+>/, '').trim() || 'Unknown',
          snippet: m.snippet || '', unread: m.unread,
        })));
      }
      if (calRes.status === 'fulfilled' && calRes.value?.length) {
        const now = new Date();
        setEvents(calRes.value.map((e: any) => ({
          id: e.id,
          time: new Date(e.start).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false }),
          title: e.title,
          upcoming: new Date(e.start) > now,
          meetingLink: e.meetingLink || null,
        })));
      }
      if (projRes.status === 'fulfilled') {
        setProjects(projRes.value.map((p: any) => ({
          id: p.id, name: p.name,
          importance: p.importance || 1,
          status: p.status,
          lastTouched: timeAgo(p.last_touched),
        })));
      }
      if (briefRes.status === 'fulfilled' && briefRes.value) {
        setBriefData({ promiseCount: briefRes.value.open_promises?.length || 0, ideaCount: briefRes.value.recent_ideas?.length || 0 });
      }
      setLoading(false);
    });
  }, []);

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    const files = Array.from(e.dataTransfer.files).map(f => (f as any).path).filter(Boolean);
    if (!files.length) return;
    setIngestMsg(`Ingesting ${files.length} file(s)...`);
    try {
      const results = await window.lighthaus.ingest.files(files);
      const ok = results.filter((r: any) => r.success).length;
      setIngestMsg(`✓ ${ok}/${files.length} ingested`);
    } catch { setIngestMsg('Ingest failed'); }
    setTimeout(() => setIngestMsg(''), 4000);
  };

  const handleDialogIngest = async () => {
    setIngestMsg('Opening file picker...');
    try {
      const results = await window.lighthaus.ingest.dialog();
      const ok = results.filter((r: any) => r.success).length;
      setIngestMsg(ok > 0 ? `✓ ${ok} file(s) ingested` : 'No files ingested');
    } catch { setIngestMsg('Ingest failed'); }
    setTimeout(() => setIngestMsg(''), 4000);
  };

  return (
    <div className="grid gap-4 w-full" style={{gridTemplateColumns:"260px minmax(0,1fr)",alignItems:"start"}}>

      {/* ── LEFT COLUMN ── */}
      <div className="flex flex-col gap-4 min-w-0">

        {/* Promises */}
        <Widget
          title="Promises"
          badge={promises.length > 0 ? `${promises.length} active` : undefined}
          badgeColor={overdue.length > 0 ? 'text-error' : 'text-secondary'}
        >
          {promises.length === 0 ? (
            <p className="font-mono text-xs text-on-surface-variant py-1">No open promises</p>
          ) : (
            <div className="flex flex-col gap-2">
              {overdue.length > 0 && (
                <div className="rounded-lg bg-error/8 p-3 flex flex-col gap-2">
                  <span className="font-mono text-xs text-error font-bold uppercase tracking-widest">Overdue</span>
                  {overdue.map(p => (
                    <div key={p.id} onClick={() => onSelectPromise(p)} className="flex items-start gap-2 cursor-pointer group">
                      <span className="material-symbols-outlined text-error text-sm mt-0.5">warning</span>
                      <div>
                        <p className="text-sm font-bold text-error group-hover:underline">{p.title}</p>
                        <p className="font-mono text-xs text-error/70">{p.detectedAgo}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {active.map(p => (
                <div key={p.id} onClick={() => onSelectPromise(p)}
                  className="flex items-start gap-2 cursor-pointer group border-l-2 border-secondary/40 pl-3 hover:border-secondary transition-all min-w-0">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-on-surface group-hover:text-secondary transition-colors">{p.title}</p>
                    <p className="font-mono text-xs text-on-surface-variant">{p.detectedAgo}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Widget>

        {/* Projects */}
        {projects.length > 0 && (
          <Widget title="Projects" badge={`${projects.length}`} badgeColor="text-tertiary">
            <div className="flex flex-col gap-2">
              {projects.map(p => {
                const colorMap: Record<string, string> = { active: 'text-primary', stalled: 'text-tertiary', complete: 'text-secondary' };
                const dotColor: Record<string, string> = { active: 'bg-primary', stalled: 'bg-tertiary', complete: 'bg-secondary' };
                return (
                  <div key={p.id} className="flex items-center gap-3 py-1.5 border-b border-outline-variant/20 last:border-0 min-w-0">
                    <div className="flex gap-1">
                      {[0,1,2,3].map(i => (
                        <div key={i} className={`w-2 h-2 rounded-full ${i < p.importance ? (dotColor[p.status] || 'bg-primary') : 'bg-outline/30'}`} />
                      ))}
                    </div>
                    <p className="flex-1 text-sm font-bold text-on-surface truncate min-w-0">{p.name}</p>
                    <span className={`font-mono text-xs font-bold uppercase ${colorMap[p.status] || 'text-primary'}`}>{p.status}</span>
                  </div>
                );
              })}
            </div>
          </Widget>
        )}

        {/* Ingest */}
        <Widget
          title="Ingest"
          action={
            <button onClick={handleDialogIngest}
              className="flex items-center gap-1 px-2 py-1 rounded bg-primary/10 hover:bg-primary/20 transition-all">
              <span className="material-symbols-outlined text-primary" style={{fontSize:14}}>folder_open</span>
              <span className="font-mono text-xs text-primary font-bold">Browse</span>
            </button>
          }
          compact
        >
          <div
            onDrop={handleDrop}
            onDragOver={e => e.preventDefault()}
            className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-outline/40 hover:border-primary/40 py-3 px-4 cursor-pointer transition-all group"
            onClick={handleDialogIngest}
          >
            <span className="material-symbols-outlined text-on-surface-variant group-hover:text-primary transition-colors" style={{fontSize:18}}>upload_file</span>
            <span className="font-mono text-xs text-on-surface-variant group-hover:text-primary transition-colors">
              {ingestMsg || 'Drop files or click to browse'}
            </span>
          </div>
        </Widget>

      </div>

      {/* ── RIGHT COLUMN ── */}
      <div className="flex flex-col gap-4 min-w-0">

        {/* Today header + calendar */}
        <Widget
          title="Today"
          badge={dateLabel}
          badgeColor="text-on-surface-variant"
          action={
            <button onClick={onOpenCalendar}
              className="font-mono text-xs text-primary/60 hover:text-primary transition-colors">Full calendar →</button>
          }
        >
          {loading ? (
            <p className="font-mono text-xs text-on-surface-variant">Loading...</p>
          ) : events.length === 0 ? (
            <p className="font-mono text-xs text-on-surface-variant py-1">No events today</p>
          ) : (
            <div className="flex flex-col gap-2">
              {events.map(evt => (
                <div key={evt.id} className="flex items-center gap-3">
                  <span className={`font-mono text-xs font-bold w-12 flex-shrink-0 ${evt.upcoming ? 'text-primary' : 'text-on-surface-variant'}`}>
                    {evt.time}
                  </span>
                  <span className={`text-sm font-bold flex-1 truncate ${evt.upcoming ? 'text-on-surface' : 'text-on-surface-variant'}`}>
                    {evt.title}
                  </span>
                  {evt.meetingLink && (
                    <button
                      onClick={() => window.lighthaus?.shell?.openExternal(evt.meetingLink!)}
                      className="flex items-center gap-1 px-2 py-0.5 rounded bg-primary/10 hover:bg-primary/20 border border-primary/20 transition-all flex-shrink-0"
                    >
                      <span className="material-symbols-outlined text-primary" style={{fontSize:12}}>videocam</span>
                      <span className="font-mono text-xs text-primary font-bold">Join</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </Widget>

        {/* Brain search */}
        <Widget
          title="Brain Search"
          badge={briefData ? `${briefData.ideaCount} ideas · ${briefData.promiseCount} promises` : undefined}
          badgeColor="text-tertiary"
          action={
            <button onClick={onOpenBrain}
              className="font-mono text-xs text-primary/60 hover:text-primary transition-colors">Open brain →</button>
          }
        >
          <BrainSearchInline />
        </Widget>

        {/* Priority inbox */}
        <Widget
          title="Priority Inbox"
          badge={emails.filter(e => e.unread).length > 0 ? `${emails.filter(e => e.unread).length} unread` : undefined}
          badgeColor="text-primary"
          action={
            <button onClick={onOpenEmail}
              className="font-mono text-xs text-primary/60 hover:text-primary transition-colors">Open inbox →</button>
          }
        >
          {loading ? (
            <p className="font-mono text-xs text-on-surface-variant">Loading...</p>
          ) : emails.length === 0 ? (
            <p className="font-mono text-xs text-on-surface-variant">No emails — connect Gmail in Settings</p>
          ) : (
            <div className="flex flex-col divide-y divide-outline-variant/15">
              {emails.map((email, i) => (
                <div key={email.id} onClick={onOpenEmail}
                  className={`flex flex-col gap-0.5 py-2.5 cursor-pointer group min-w-0 ${ i === 0 ? 'pl-3 border-l-2 border-primary' : 'pl-3 border-l-2 border-transparent hover:border-outline'}`}>
                  <div className="flex items-center gap-2 min-w-0">
                    {email.unread && <span className="w-1.5 h-1.5 rounded-full bg-primary flex-shrink-0" />}
                    <p className={`text-sm font-bold truncate min-w-0 overflow-hidden group-hover:text-primary transition-colors ${email.unread ? 'text-on-surface' : 'text-on-surface-variant'}`}>
                      {email.subject}
                    </p>
                  </div>
                  <p className="font-mono text-xs text-on-surface-variant truncate pl-3.5 min-w-0 overflow-hidden">
                    {email.from} · {email.snippet}
                  </p>
                </div>
              ))}
            </div>
          )}
        </Widget>

      </div>
    </div>
  );
};

/* ── Inline brain search (compact) ── */
const BrainSearchInline: React.FC = () => {
  const [query, setQuery]     = useState('');
  const [results, setResults] = useState<any[]>([]);
  const [searching, setSearching] = useState(false);

  const search = async () => {
    if (!query.trim() || !window.lighthaus) return;
    setSearching(true);
    try {
      const res = await window.lighthaus.brain.search(query);
      setResults(res.slice(0, 5));
    } catch { setResults([]); }
    setSearching(false);
  };

  const TYPE_COLOR: Record<string, string> = {
    IDEA: 'text-tertiary', PROMISE: 'text-secondary', TASK: 'text-primary',
    MEMORY: 'text-primary', PERSON: 'text-secondary', INSIGHT: 'text-tertiary',
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-2">
        <input
          value={query}
          onChange={e => setQuery(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && search()}
          placeholder="Search your brain..."
          className="flex-1 bg-surface-container-high rounded-lg px-3 py-2 text-sm text-on-surface font-sans outline-none focus:ring-1 focus:ring-primary/40 border border-outline/20 placeholder:text-on-surface-variant/50"
        />
        <button onClick={search} disabled={searching}
          className="flex items-center gap-1 px-3 py-2 rounded-lg bg-primary/10 hover:bg-primary/20 border border-primary/20 transition-all disabled:opacity-50">
          <span className="material-symbols-outlined text-primary" style={{fontSize:16}}>search</span>
        </button>
      </div>
      {results.length > 0 && (
        <div className="flex flex-col gap-1.5">
          {results.map((r: any) => (
            <div key={r.id} className="flex items-start gap-2 py-1.5 border-b border-outline-variant/15 last:border-0">
              <span className={`font-mono text-xs font-bold flex-shrink-0 mt-0.5 ${TYPE_COLOR[r.type] || 'text-primary'}`}>
                {r.type?.slice(0,4)}
              </span>
              <p className="text-sm text-on-surface leading-snug">{r.content}</p>
            </div>
          ))}
        </div>
      )}
      {searching && <p className="font-mono text-xs text-on-surface-variant">Searching...</p>}
    </div>
  );
};

export default DashboardPanel;
