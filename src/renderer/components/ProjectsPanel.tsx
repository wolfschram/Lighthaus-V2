import React, { useState, useEffect, useRef } from 'react';

/* ── Types ── */

interface ProjectCard {
  id: string;
  name: string;
  importance: number;
  status: string;
  statusColor: 'primary' | 'secondary' | 'tertiary';
  lastTouched: string;
}

/* ── Helpers ── */

const MAX_DOTS = 4;

const STATUS_CLASSES: Record<string, { bg: string; text: string; nameText: string }> = {
  primary: {
    bg: 'bg-primary/20',
    text: 'text-primary',
    nameText: 'text-primary',
  },
  secondary: {
    bg: 'bg-secondary/20',
    text: 'text-secondary',
    nameText: 'text-on-surface',
  },
  tertiary: {
    bg: 'bg-tertiary/20',
    text: 'text-tertiary',
    nameText: 'text-tertiary',
  },
};

function statusToColor(status: string): 'primary' | 'secondary' | 'tertiary' {
  switch (status) {
    case 'active': return 'primary';
    case 'stalled': return 'tertiary';
    case 'complete': return 'secondary';
    default: return 'secondary';
  }
}

function timeAgo(timestamp: number | null): string {
  if (!timestamp) return 'Unknown';
  const diff = Date.now() - timestamp;
  const hours = Math.floor(diff / (1000 * 60 * 60));
  if (hours < 1) return `${Math.max(1, Math.floor(diff / (1000 * 60)))}m ago`;
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

function statusLabel(status: string): string {
  switch (status) {
    case 'active': return 'Active';
    case 'stalled': return 'Stalled';
    case 'complete': return 'Complete';
    default: return status;
  }
}

/* ── Component ── */

const ProjectsPanel: React.FC = () => {
  const [projects, setProjects] = useState<ProjectCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [newName, setNewName] = useState('');
  const [newImportance, setNewImportance] = useState(2);
  const [adding, setAdding] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const addProject = async () => {
    if (!newName.trim() || !window.lighthaus) return;
    setAdding(true);
    try {
      await (window.lighthaus.brain as any).addProject(newName.trim(), newImportance);
      setNewName('');
      setNewImportance(2);
      setShowAdd(false);
      // Reload
      const raw = await window.lighthaus.brain.getProjects('all');
      setProjects(raw.map((p: any) => ({
        id: p.id, name: p.name,
        importance: p.importance || 1,
        status: statusLabel(p.status),
        statusColor: statusToColor(p.status),
        lastTouched: timeAgo(p.last_touched),
      })));
    } catch (e) { console.error(e); }
    setAdding(false);
  };

  useEffect(() => {
    if (!window.lighthaus) {
      setLoading(false);
      return;
    }

    const load = async () => {
      try {
        const raw = await window.lighthaus.brain.getProjects('all');
        setProjects(raw.map((p: any) => ({
          id: p.id,
          name: p.name,
          importance: p.importance || 1,
          status: statusLabel(p.status),
          statusColor: statusToColor(p.status),
          lastTouched: timeAgo(p.last_touched),
        })));
      } catch {
        // DB not available
      }
      setLoading(false);
    };

    load();
  }, []);

  return (
    <section className="flex flex-col gap-6">
      {/* Section header */}
      <div className="flex justify-between items-end border-b-2 border-outline pb-2">
        <h2 className="font-heading text-3xl font-bold text-on-surface">Projects</h2>
        <button onClick={() => { setShowAdd(v => !v); setTimeout(() => inputRef.current?.focus(), 50); }}
          className="flex items-center gap-1 px-3 py-1.5 rounded-lg border-2 border-urgent-amber/60 hover:border-urgent-amber text-urgent-amber hover:shadow-[0_0_12px_rgba(245,158,11,0.3)] transition-all">
          <span className="material-symbols-outlined" style={{fontSize:18}}>add</span>
          <span className="font-mono text-xs font-bold uppercase">New Project</span>
        </button>
      </div>

      {showAdd && (
        <div className="rounded-xl border-2 border-urgent-amber/50 bg-surface-container-low p-4 flex flex-col gap-3 shadow-[0_0_16px_rgba(245,158,11,0.15)]">
          <p className="font-mono text-xs text-urgent-amber font-bold uppercase tracking-widest">New Project</p>
          <input
            ref={inputRef}
            value={newName}
            onChange={e => setNewName(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') addProject(); if (e.key === 'Escape') setShowAdd(false); }}
            placeholder="Project name..."
            className="bg-surface-container-high rounded-lg px-3 py-2 text-sm text-on-surface outline-none focus:ring-1 focus:ring-urgent-amber/50 border border-outline/20"
          />
          <div className="flex items-center gap-3">
            <span className="font-mono text-xs text-on-surface-variant">Priority:</span>
            {[1,2,3,4].map(n => (
              <button key={n} onClick={() => setNewImportance(n)}
                className={`w-6 h-6 rounded-full transition-all ${
                  n <= newImportance ? 'bg-urgent-amber shadow-[0_0_6px_rgba(245,158,11,0.4)]' : 'bg-outline/30'
                }`} />
            ))}
          </div>
          <div className="flex gap-2">
            <button onClick={addProject} disabled={adding || !newName.trim()}
              className="flex-1 py-2 rounded-lg bg-urgent-amber/20 border border-urgent-amber/60 font-mono text-xs font-bold uppercase text-urgent-amber hover:bg-urgent-amber/30 disabled:opacity-40 transition-all">
              {adding ? 'Adding...' : 'Add Project'}
            </button>
            <button onClick={() => setShowAdd(false)}
              className="px-4 py-2 rounded-lg bg-surface-container border border-outline/20 font-mono text-xs text-on-surface-variant hover:text-on-surface transition-all">
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="flex-1 space-y-5 overflow-y-auto pr-2">
        {loading ? (
          <p className="text-sm text-on-surface-variant font-mono p-6">Loading...</p>
        ) : projects.length === 0 ? (
          <p className="text-sm text-on-surface-variant font-mono p-6">No projects yet</p>
        ) : (
          projects.map((project) => {
            const styles = STATUS_CLASSES[project.statusColor];
            return (
              <div
                key={project.id}
                className="bg-surface p-6 rounded-xl panel-border hover:bg-surface-container transition-all cursor-pointer"
              >
                <div className="flex justify-between items-start mb-4">
                  <h3 className={`text-2xl font-bold ${styles.nameText}`}>
                    {project.name}
                  </h3>
                  <div className="flex gap-1.5">
                    {Array.from({ length: MAX_DOTS }).map((_, i) => (
                      <div
                        key={i}
                        className={`w-2.5 h-2.5 rounded-full ${
                          i < project.importance
                            ? `bg-${project.statusColor}`
                            : 'bg-outline'
                        }`}
                      />
                    ))}
                  </div>
                </div>
                <div className="flex justify-between items-center mt-8">
                  <span
                    className={`px-3 py-1 rounded-md ${styles.bg} ${styles.text} font-mono text-xs font-bold uppercase tracking-wider`}
                  >
                    {project.status}
                  </span>
                  <span className="font-mono text-xs text-on-surface-variant font-bold">
                    Updated {project.lastTouched}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
};

export default ProjectsPanel;
