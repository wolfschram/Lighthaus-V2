import React, { useState, useEffect } from 'react';

interface StatusBarProps {
  refreshKey?: number;
}

/* ── Component ── */

const formatSessionTime = (ts: number | null) => {
  if (!ts) return '--';
  return new Date(ts).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
};

const StatusBar: React.FC<StatusBarProps> = ({ refreshKey = 0 }) => {
  const [lastSessionAt, setLastSessionAt] = useState<number | null>(null);
  const [totalItems, setTotalItems] = useState(0);
  const [newToday, setNewToday] = useState(0);
  const [recordingDuration, setRecordingDuration] = useState<string>('--');

  useEffect(() => {
    if (!window.lighthaus) return;

    const load = async () => {
      // Session info
      try {
        const sessions = await window.lighthaus.brain.getSessions(1);
        if (sessions.length > 0) {
          setLastSessionAt(sessions[0].started_at);
        }
      } catch {
        // Sessions not available
      }

      // Stats
      try {
        const stats = await (window.lighthaus as any).stats.get();
        setTotalItems(stats.totalItems ?? 0);
        setNewToday(stats.newToday ?? 0);
        if (stats.lastSessionAt) {
          setLastSessionAt(stats.lastSessionAt);
        }
      } catch {
        // Stats not available
      }
    };

    load();
    const interval = setInterval(load, 15000);
    return () => clearInterval(interval);
  }, [refreshKey]);

  useEffect(() => {
    const interval = setInterval(async () => {
      if (!window.lighthaus) return;
      try {
        const status = await window.lighthaus.recording.getStatus();
        if (status.recording && status.duration > 0) {
          const mins = Math.floor(status.duration / 60).toString().padStart(2, '0');
          const secs = (status.duration % 60).toString().padStart(2, '0');
          setRecordingDuration(`${mins}:${secs}`);
        } else {
          setRecordingDuration('--');
        }
      } catch {
        setRecordingDuration('--');
      }
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  return (
    <footer className="fixed bottom-0 w-full flex justify-between items-center px-8 h-10 bg-surface border-t-2 border-outline z-50">
      <div className="flex gap-8">
        <div className="flex items-center gap-3">
          <span className="font-mono text-xs font-bold text-on-surface-variant uppercase tracking-widest">
            Last Session:
          </span>
          <span className="font-mono text-xs font-bold text-primary">
            {formatSessionTime(lastSessionAt)}
          </span>
        </div>
        <div className="flex items-center gap-3">
          <span className="font-mono text-xs font-bold text-on-surface-variant uppercase tracking-widest">
            Time Active:
          </span>
          <span className="font-mono text-xs font-bold text-primary">
            {recordingDuration}
          </span>
        </div>
      </div>
      <div className="flex gap-8 items-center">
        <div className="flex items-center gap-3">
          <span className="font-mono text-xs font-bold text-on-surface-variant uppercase tracking-widest">
            Data Points:
          </span>
          <span className="font-mono text-xs font-bold text-secondary">
            {totalItems}
          </span>
        </div>
        <div className="flex items-center gap-3">
          <span className="font-mono text-xs font-bold text-on-surface-variant uppercase tracking-widest">
            New Today:
          </span>
          <span className="font-mono text-xs font-bold text-secondary">
            {newToday}
          </span>
        </div>
        <span className="font-mono text-[10px] font-bold text-on-surface-variant/50 ml-6 uppercase tracking-tighter">
          Lighthaus AI &bull; Nocturne Blue v2.0
        </span>
      </div>
    </footer>
  );
};

export default StatusBar;
