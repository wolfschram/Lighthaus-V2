import React, { useState, useEffect } from 'react';

/* ── Types ── */

interface EmailItem {
  id: string;
  subject: string;
  from: string;
  snippet: string;
  priority: boolean;
}

interface CalendarEvent {
  id: string;
  time: string;
  title: string;
  upcoming: boolean;
}

interface TodayPanelProps {
  onOpenEmail?: () => void;
}

/* ── Component ── */

const TodayPanel: React.FC<TodayPanelProps> = ({ onOpenEmail }) => {
  const today = new Date();
  const dateLabel = today.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

  const [emails, setEmails] = useState<EmailItem[]>([]);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [briefData, setBriefData] = useState<{ promiseCount: number; ideaCount: number } | null>(null);
  const [emailError, setEmailError] = useState(false);
  const [calendarError, setCalendarError] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!window.lighthaus) {
      setLoading(false);
      return;
    }

    const load = async () => {
      // Fetch inbox
      try {
        const messages = await window.lighthaus.gmail.getMessages(undefined, 7);
        if (messages.length > 0) {
          setEmails(messages.map((m: any, i: number) => ({
            id: m.id,
            subject: m.subject || '(no subject)',
            from: m.from?.replace(/<[^>]+>/, '').trim() || 'Unknown',
            snippet: m.snippet || '',
            priority: i === 0 && m.unread,
          })));
        } else {
          setEmailError(true);
        }
      } catch {
        setEmailError(true);
      }

      // Fetch calendar
      try {
        const calEvents = await window.lighthaus.calendar.getToday();
        if (calEvents.length > 0) {
          const now = new Date();
          setEvents(calEvents.map((e: any) => {
            const start = new Date(e.start);
            const isUpcoming = start > now;
            return {
              id: e.id,
              time: start.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false }),
              title: e.title,
              upcoming: isUpcoming,
            };
          }));
        } else {
          setCalendarError(true);
        }
      } catch {
        setCalendarError(true);
      }

      // Fetch brief data
      try {
        const brief = await window.lighthaus.brain.getTodayBrief();
        setBriefData({
          promiseCount: brief.open_promises?.length || 0,
          ideaCount: brief.recent_ideas?.length || 0,
        });
      } catch {
        // Brief data unavailable
      }

      setLoading(false);
    };

    load();
  }, []);

  const briefLabel = briefData
    ? `${briefData.promiseCount} promises, ${briefData.ideaCount} ideas`
    : '3 minutes \u2022 AI Generated';

  return (
    <section className="flex flex-col gap-6">
      {/* Section header */}
      <div className="flex justify-between items-end border-b-2 border-outline pb-2">
        <h2 className="font-heading text-3xl font-bold text-on-surface">Today</h2>
        <span className="font-mono text-sm font-bold text-primary uppercase tracking-widest">
          {dateLabel}
        </span>
      </div>

      {/* Morning brief */}
      <button className="w-full flex items-center justify-between p-5 rounded-xl bg-surface panel-border group hover:bg-surface-container transition-all">
        <div className="flex items-center gap-4">
          <span className="material-symbols-outlined text-primary text-3xl group-hover:scale-110 transition-transform">
            play_circle
          </span>
          <div className="text-left">
            <p className="font-bold text-lg text-on-surface">Morning Summary</p>
            <p className="font-mono text-xs text-on-surface-variant font-bold uppercase tracking-wide">
              {briefLabel}
            </p>
          </div>
        </div>
        <div className="flex gap-1.5">
          <span className="w-1.5 h-4 bg-primary/40 rounded-full" />
          <span className="w-1.5 h-7 bg-primary rounded-full" />
          <span className="w-1.5 h-3 bg-primary/60 rounded-full" />
        </div>
      </button>

      {/* Priority inbox */}
      <div className="flex-1 bg-surface rounded-xl p-5 panel-border flex flex-col gap-4 overflow-y-auto">
        <p className="font-mono text-xs text-primary font-bold uppercase tracking-widest border-b-2 border-outline pb-2">
          Priority Inbox
        </p>
        {loading ? (
          <p className="text-sm text-on-surface-variant font-mono">Loading...</p>
        ) : emailError ? (
          <p className="text-sm text-on-surface-variant font-mono">Connect Gmail in settings</p>
        ) : (
          <div className="space-y-6">
            {emails.map((email, i) => (
              <div
                key={email.id}
                onClick={onOpenEmail}
                className={`pl-4 group cursor-pointer transition-all ${
                  i === 0
                    ? 'focus-beam'
                    : 'border-l-4 border-transparent hover:border-outline'
                }`}
              >
                <p className="font-bold text-base text-on-surface group-hover:text-primary transition-colors">
                  {email.subject}
                </p>
                <p className="text-sm text-on-surface-variant">
                  From: {email.from} &bull; {email.snippet}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Calendar */}
      <div className="h-44 bg-surface rounded-xl p-5 panel-border flex flex-col gap-3">
        <p className="font-mono text-xs text-primary font-bold uppercase tracking-widest border-b-2 border-outline pb-2">
          Calendar
        </p>
        {calendarError ? (
          <p className="text-sm text-on-surface-variant font-mono">No events today</p>
        ) : (
          <div className="space-y-3">
            {events.map((evt) => (
              <div key={evt.id} className="flex items-center gap-4">
                <span
                  className={`font-mono text-sm font-bold ${
                    evt.upcoming ? 'text-primary' : 'text-on-surface-variant'
                  }`}
                >
                  {evt.time}
                </span>
                <span
                  className={`font-bold ${
                    evt.upcoming ? 'text-on-surface' : 'text-on-surface-variant'
                  }`}
                >
                  {evt.title}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};

export default TodayPanel;
