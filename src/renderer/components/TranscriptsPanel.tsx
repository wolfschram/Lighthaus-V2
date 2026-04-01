import React, { useState, useEffect } from 'react';

const TranscriptsPanel: React.FC = () => {
  const [sessions, setSessions] = useState<any[]>([]);
  const [unextractedIds, setUnextractedIds] = useState<Set<string>>(new Set());

  const load = async () => {
    if (!window.lighthaus) return;
    try {
      const [data, unextracted] = await Promise.all([
        window.lighthaus.brain.getSessions(20),
        window.lighthaus.brain.getUnextractedSessions(),
      ]);
      setSessions(data);
      setUnextractedIds(new Set(unextracted.map((s: any) => s.id)));
    } catch {}
  };

  const handleDelete = async (sessionId: string) => {
    if (!window.lighthaus) return;
    await window.lighthaus.brain.deleteSession(sessionId);
    setSessions(prev => prev.filter(s => s.id !== sessionId));
  };

  useEffect(() => {
    load();
    const interval = setInterval(load, 10000);
    return () => clearInterval(interval);
  }, []);

  return (
    <section className="flex flex-col gap-6 max-w-4xl">
      <div className="flex justify-between items-end pb-2">
        <h2 className="font-heading text-3xl font-bold text-on-surface">Transcripts</h2>
        <span className="font-mono text-sm font-bold text-primary uppercase">{sessions.length} Sessions</span>
      </div>
      <div className="flex flex-col gap-4">
        {sessions.length === 0 ? (
          <p className="text-sm text-on-surface-variant font-mono p-6">No sessions yet. Use Push to Talk to start recording.</p>
        ) : (
          sessions.map((s) => {
            const date = new Date(s.started_at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
            const duration = s.ended_at ? Math.round((s.ended_at - s.started_at) / 1000) : null;
            return (
              <div key={s.id} className="bg-surface rounded-xl p-5 panel-border flex flex-col gap-3">
                <div className="flex justify-between items-center">
                  <span className="font-mono text-xs text-primary font-bold uppercase tracking-widest">{date}</span>
                  <div className="flex gap-2 items-center">
                    <span className="px-2 py-0.5 rounded bg-primary/10 text-primary font-mono text-xs uppercase">{s.mode}</span>
                    {unextractedIds.has(s.id) && (
                      <span className="px-2 py-0.5 rounded bg-tertiary/10 text-tertiary font-mono text-xs uppercase">
                        pending extraction
                      </span>
                    )}
                    {duration && <span className="font-mono text-xs text-on-surface-variant">{duration}s</span>}
                    <button
                      onClick={() => handleDelete(s.id)}
                      className="ml-2 text-on-surface-variant hover:text-error transition-colors"
                      title="Delete session"
                    >
                      <span className="material-symbols-outlined text-base">close</span>
                    </button>
                  </div>
                </div>
                <p className="text-sm text-on-surface leading-relaxed">
                  {s.transcript || <span className="text-on-surface-variant italic">No transcript</span>}
                </p>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
};

export default TranscriptsPanel;
