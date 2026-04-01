import React from 'react';
import type { PromiseItem } from '../App';

/* ── Types ── */

interface PromisesPanelProps {
  promises: PromiseItem[];
  onSelectPromise: (p: PromiseItem) => void;
}

/* ── Component ── */

const PromisesPanel: React.FC<PromisesPanelProps> = ({ promises, onSelectPromise }) => {
  const overdue = promises.filter((p) => p.overdue);
  const active = promises.filter((p) => !p.overdue);
  const totalActive = promises.length;

  return (
    <section className="flex flex-col gap-6">
      {/* Section header */}
      <div className="flex justify-between items-end border-b-2 border-outline pb-2">
        <h2 className="font-heading text-3xl font-bold text-on-surface">Promises</h2>
        <span className="font-mono text-sm font-bold text-primary uppercase">
          {totalActive} Active
        </span>
      </div>

      <div className="flex-1 bg-surface rounded-xl panel-border overflow-hidden flex flex-col">
        {/* Overdue section */}
        {overdue.length > 0 && (
          <div className="p-6 bg-error/10 border-b-2 border-error/20">
            <p className="font-mono text-xs text-error font-bold uppercase tracking-widest mb-4">
              Overdue Tasks
            </p>
            <div className="space-y-6">
              {overdue.map((p) => (
                <div
                  key={p.id}
                  className="group cursor-pointer"
                  onClick={() => onSelectPromise(p)}
                >
                  <div className="flex justify-between items-start mb-1">
                    <p className="font-bold text-lg text-error">{p.title}</p>
                    <span className="material-symbols-outlined text-error">
                      warning
                    </span>
                  </div>
                  <p className="font-mono text-xs font-bold text-error/80 uppercase">
                    Detected: {p.detectedAgo}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* In-progress section */}
        <div className="p-6 flex-1 overflow-y-auto space-y-6">
          <p className="font-mono text-xs text-secondary font-bold uppercase tracking-widest mb-4">
            In Progress
          </p>
          {active.map((p) => (
            <div
              key={p.id}
              className="group cursor-pointer border-l-4 border-outline pl-4 hover:border-primary transition-all"
              onClick={() => onSelectPromise(p)}
            >
              <p className="font-bold text-lg text-on-surface">{p.title}</p>
              <p className="font-mono text-xs text-on-surface-variant font-bold uppercase">
                Detected: {p.detectedAgo}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default PromisesPanel;
