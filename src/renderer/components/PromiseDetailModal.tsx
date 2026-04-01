import React from 'react';
import type { PromiseItem } from '../App';

/* ── Types ── */

interface PromiseDetailModalProps {
  promise: PromiseItem;
  onClose: () => void;
  onDone: () => void;
  onSnooze: () => void;
  onNeverRemind: () => void;
}

/* ── Helpers ── */

function urgencyColor(urgency: PromiseItem['urgency']): string {
  switch (urgency) {
    case 'overdue':
      return 'text-error';
    case 'due-soon':
      return 'text-urgent-amber';
    case 'fresh':
      return 'text-on-surface';
  }
}

function urgencyLabel(urgency: PromiseItem['urgency']): string {
  switch (urgency) {
    case 'overdue':
      return 'Overdue';
    case 'due-soon':
      return 'Due Soon';
    case 'fresh':
      return 'Fresh';
  }
}

/* ── Component ── */

const PromiseDetailModal: React.FC<PromiseDetailModalProps> = ({
  promise,
  onClose,
  onDone,
  onSnooze,
  onNeverRemind,
}) => {
  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-6"
      onClick={onClose}
    >
      {/* Backdrop */}
      <div className="absolute inset-0 bg-background/80 backdrop-blur-sm" />

      {/* Modal card */}
      <div
        className="glass-panel rounded-xl overflow-hidden relative shadow-2xl w-full max-w-3xl z-10"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Focus beam */}
        <div className="absolute left-0 top-0 bottom-0 w-1 bg-primary" />

        {/* Close button */}
        <button
          onClick={onClose}
          className="absolute top-6 right-6 text-on-surface-variant hover:text-on-surface transition-colors z-10"
        >
          <span className="material-symbols-outlined">close</span>
        </button>

        <div className="p-10 lg:p-14 flex flex-col gap-12">
          {/* Header */}
          <div className="flex justify-between items-start pr-8">
            <div className="flex flex-col gap-1">
              <h2 className="font-heading text-4xl font-bold text-on-surface tracking-tight">
                {promise.person}
              </h2>
              <div className="flex items-center gap-2 text-on-surface-variant text-sm">
                <span className="material-symbols-outlined text-base">
                  schedule
                </span>
                <span className="font-mono">{promise.detectedAgo}</span>
              </div>
            </div>
            <div className="bg-white/5 border-2 border-white/10 px-4 py-1.5 rounded-full">
              <span className="font-mono text-[10px] font-bold tracking-widest uppercase text-on-surface">
                ACTIVE
              </span>
            </div>
          </div>

          {/* Promise text */}
          <div className="flex flex-col gap-4">
            <span className="font-mono text-[10px] font-bold tracking-[0.2em] text-primary uppercase">
              THE PROMISE
            </span>
            <p className="text-2xl lg:text-3xl text-on-surface-variant leading-snug font-medium italic">
              {promise.quote}
            </p>
          </div>

          {/* Meta grid */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-12 pt-10 border-t-2 border-white/5">
            <div className="flex flex-col gap-1">
              <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                ELAPSED
              </span>
              <span className="text-xl text-on-surface">{promise.elapsed}</span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                CATEGORY
              </span>
              <span className="text-xl text-on-surface">{promise.category}</span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                URGENCY
              </span>
              <span className={`text-xl ${urgencyColor(promise.urgency)}`}>
                {urgencyLabel(promise.urgency)}
              </span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                REFERENCE
              </span>
              <span className="font-mono text-xl text-on-surface-variant">
                {promise.reference}
              </span>
            </div>
          </div>
        </div>

        {/* Action bar */}
        <div className="bg-black/20 border-t-2 border-white/5 px-10 py-8 flex flex-wrap gap-6 items-center justify-between">
          <div className="flex gap-4">
            <button
              onClick={onDone}
              className="flex items-center gap-2 bg-primary text-on-primary px-8 py-3 rounded font-mono font-bold text-xs uppercase tracking-widest hover:brightness-110 transition-all"
            >
              DONE
            </button>
            <button
              onClick={onSnooze}
              className="flex items-center gap-2 bg-white/5 border-2 border-white/10 text-on-surface px-8 py-3 rounded font-mono font-bold text-xs uppercase tracking-widest hover:bg-white/10 transition-all"
            >
              SNOOZE
            </button>
          </div>
          <button
            onClick={onNeverRemind}
            className="text-on-surface-variant hover:text-error transition-colors font-mono text-[10px] font-bold uppercase tracking-widest"
          >
            NEVER REMIND ME
          </button>
        </div>
      </div>
    </div>
  );
};

export default PromiseDetailModal;
