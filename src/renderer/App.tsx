import React, { useState, useEffect } from 'react';
import TodayPanel from './components/TodayPanel';
import PromisesPanel from './components/PromisesPanel';
import ProjectsPanel from './components/ProjectsPanel';
import BrainSearchPanel from './components/BrainSearchPanel';
import StatusBar from './components/StatusBar';
import PromiseDetailModal from './components/PromiseDetailModal';
import SettingsPanel from './components/SettingsPanel';
import TranscriptsPanel from './components/TranscriptsPanel';
import EmailPanel from './components/EmailPanel';
import CalendarPanel from './components/CalendarPanel';
import DashboardPanel from './components/DashboardPanel';

/* ── Window type declaration ── */

declare global {
  interface Window {
    lighthaus: {
      brain: {
        search: (query: string) => Promise<any[]>;
        addItem: (type: string, content: string, confidence?: number, speaker?: string) => Promise<string>;
        getPromises: (status: 'active' | 'overdue' | 'resolved' | 'all') => Promise<any[]>;
        getProjects: (status: 'active' | 'stalled' | 'complete' | 'all') => Promise<any[]>;
        getTodayBrief: () => Promise<any>;
        getPerson: (name: string) => Promise<any | null>;
        markResolved: (id: string) => Promise<boolean>;
        getSessions: (limit: number) => Promise<any[]>;
        deleteSession: (id: string) => Promise<{ success: boolean }>;
        getUnextractedSessions: () => Promise<any[]>;
        getAccountabilityQueue: () => Promise<any[]>;
      };
      gmail: {
        getMessages: (query?: string, limit?: number) => Promise<any[]>;
        getMessage: (id: string) => Promise<any>;
        sendMessage: (opts: any) => Promise<{ success: boolean; error?: string }>;
        trashMessage: (id: string) => Promise<{ success: boolean }>;
        markRead: (id: string) => Promise<{ success: boolean }>;
      };
      calendar: {
        getToday: () => Promise<any[]>;
        getUpcoming: (days?: number) => Promise<any[]>;
        createEvent: (opts: any) => Promise<any>;
        deleteEvent: (calendarId: string, eventId: string) => Promise<{ success: boolean }>;
      };
      recording: {
        getStatus: () => Promise<{ recording: boolean; mode: string; sessionId: string | null; duration: number }>;
      };
      auth: {
        startGoogle: () => Promise<{ success: boolean; error?: string }>;
      };
      shell: {
        openExternal: (url: string) => Promise<void>;
      };
      ingest: {
        file: (filePath: string) => Promise<{ success: boolean; filename: string; itemsInserted: number; error?: string }>;
        files: (filePaths: string[]) => Promise<Array<{ success: boolean; filename: string; itemsInserted: number; error?: string }>>;
        url: (url: string) => Promise<{ success: boolean; filename: string; itemsInserted: number; error?: string }>;
        dialog: () => Promise<Array<{ success: boolean; filename: string; itemsInserted: number; error?: string }>>;
        isSupported: (filePath: string) => Promise<boolean>;
      };
    };
  }
}

/* ── Types ── */

export interface PromiseItem {
  id: string;
  title: string;
  person: string;
  detectedAgo: string;
  overdue: boolean;
  quote: string;
  category: string;
  urgency: 'overdue' | 'due-soon' | 'fresh';
  elapsed: string;
  reference: string;
}

type NavItem = 'dashboard' | 'brain' | 'promises' | 'projects' | 'transcripts' | 'settings' | 'email' | 'calendar';

interface NavEntry {
  id: NavItem;
  icon: string;
  label: string;
}

const NAV_ITEMS: NavEntry[] = [
  { id: 'dashboard', icon: 'dashboard', label: 'Dashboard' },
  { id: 'email', icon: 'mail', label: 'Email' },
  { id: 'calendar', icon: 'calendar_month', label: 'Calendar' },
  { id: 'brain', icon: 'psychology', label: 'Brain' },
  { id: 'promises', icon: 'verified', label: 'Promises' },
  { id: 'projects', icon: 'account_tree', label: 'Projects' },
  { id: 'transcripts', icon: 'mic', label: 'Transcripts' },
  { id: 'settings', icon: 'settings', label: 'Settings' },
];

/* ── Helpers ── */

function timeAgo(timestamp: number): string {
  const diff = Date.now() - timestamp;
  const hours = Math.floor(diff / (1000 * 60 * 60));
  if (hours < 1) return `${Math.max(1, Math.floor(diff / (1000 * 60)))} min ago`;
  if (hours < 24) return `${hours} hours ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days > 1 ? 's' : ''} ago`;
}

function brainItemToPromise(item: any): PromiseItem {
  const now = Date.now();
  const isOverdue = item.due_at != null && item.due_at < now;
  const age = now - item.created_at;
  const hoursDiff = Math.floor(age / (1000 * 60 * 60));

  let urgency: 'overdue' | 'due-soon' | 'fresh' = 'fresh';
  if (isOverdue) urgency = 'overdue';
  else if (hoursDiff > 12) urgency = 'due-soon';

  return {
    id: item.id,
    title: item.content.length > 50 ? item.content.substring(0, 50) + '...' : item.content,
    person: item.speaker === 'wolf' ? 'You' : 'Other',
    detectedAgo: timeAgo(item.created_at),
    overdue: isOverdue,
    quote: `"${item.content}"`,
    category: item.tags || 'General',
    urgency,
    elapsed: timeAgo(item.created_at).replace(' ago', ''),
    reference: `#${item.id.substring(0, 6)}`,
  };
}

/* ── Component ── */

const App: React.FC = () => {
  const [activeNav, setActiveNav] = useState<NavItem>('dashboard');
  const [isRecording, setIsRecording] = useState(false);
  const [selectedPromise, setSelectedPromise] = useState<PromiseItem | null>(null);
  const [promises, setPromises] = useState<PromiseItem[]>([]);
  const [statusBarRefresh, setStatusBarRefresh] = useState(0);
  const [preloadedEmails, setPreloadedEmails] = useState<any[]>([]);

  // Fetch recording status
  useEffect(() => {
    if (!window.lighthaus) return;

    const checkRecording = async () => {
      try {
        const status = await window.lighthaus.recording.getStatus();
        setIsRecording(status.recording);
      } catch {
        // Recording status unavailable
      }
    };

    checkRecording();
    const interval = setInterval(checkRecording, 3000);
    return () => clearInterval(interval);
  }, []);

  // Fetch promises for passing to PromisesPanel
  useEffect(() => {
    if (!window.lighthaus) return;

    const loadPromises = async () => {
      try {
        const [active, overdue] = await Promise.all([
          window.lighthaus.brain.getPromises('active'),
          window.lighthaus.brain.getPromises('overdue'),
        ]);
        // Merge: overdue first, then active (deduplicated)
        const overdueIds = new Set(overdue.map((p: any) => p.id));
        const merged = [
          ...overdue.map((p: any) => brainItemToPromise({ ...p, _overdue: true })),
          ...active.filter((p: any) => !overdueIds.has(p.id)).map(brainItemToPromise),
        ];
        setPromises(merged);
      } catch {
        // DB not available yet — show empty state
      }
    };

    const loadEmails = async () => {
      try {
        const msgs = await window.lighthaus.gmail.getMessages(undefined, 25);
        if (msgs?.length) setPreloadedEmails(msgs);
      } catch { /* Gmail not connected yet */ }
    };

    loadPromises();
    loadEmails();
  }, []);

  const handlePTT = async () => {
    if (!window.lighthaus) return;
    if (isRecording) {
      setIsRecording(false);
      try {
        await (window as any).electron.ipcRenderer.invoke('stop-session');
        setStatusBarRefresh((n) => n + 1);
        setActiveNav('transcripts');
      } catch (err) {
        console.error('[ptt] stop-session error:', err);
      }
    } else {
      try {
        const result = await (window as any).electron.ipcRenderer.invoke('start-session', 'focus');
        if (result.success) setIsRecording(true);
      } catch (err) {
        console.error('[ptt] start-session error:', err);
      }
    }
  };

  const handleDone = async (promise: PromiseItem) => {
    if (window.lighthaus) {
      await window.lighthaus.brain.markResolved(promise.id);
      setPromises((prev) => prev.filter((p) => p.id !== promise.id));
    }
    setSelectedPromise(null);
  };

  return (
    <div className="flex flex-col h-screen overflow-hidden">
      {/* Header */}
      <header className="flex justify-between items-center w-full px-6 py-4 fixed top-0 z-50 bg-surface-container-lowest/95 backdrop-blur-md border-b border-outline/20">
        <div className="flex items-center gap-4">
          <h1 className="font-heading text-2xl font-bold text-primary tracking-tight">
            Lighthaus
          </h1>
          {isRecording && (
            <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 border-2 border-primary/30">
              <span className="w-2.5 h-2.5 rounded-full bg-primary shadow-[0_0_10px_rgba(130,207,255,0.6)] animate-pulse" />
              <span className="font-mono text-xs font-bold uppercase tracking-wider text-primary">
                Live Recording
              </span>
            </div>
          )}
        </div>
        <div className="flex items-center gap-4">
          <button
            onClick={handlePTT}
            className={`flex items-center gap-3 px-6 py-2.5 rounded-lg hover:brightness-110 transition-all active:scale-95 shadow-lg ${
              isRecording
                ? 'bg-error shadow-error/20 animate-pulse'
                : 'bg-primary shadow-primary/20'
            }`}
          >
            <span className="material-symbols-outlined filled text-on-primary font-bold">
              {isRecording ? 'stop' : 'mic'}
            </span>
            <span className="font-mono font-bold uppercase tracking-wide text-on-primary text-sm">
              {isRecording ? 'Stop' : 'Push To Talk'}
            </span>
          </button>
          <span className="material-symbols-outlined filled text-primary text-3xl cursor-pointer hover:scale-110 transition-transform">
            radio_button_checked
          </span>
        </div>
      </header>

      {/* Sidebar */}
      <nav className="fixed left-0 top-0 h-full w-20 xl:w-64 flex-col py-8 bg-surface-container-low border-r border-outline/20 z-40 hidden md:flex">
        <div className="px-6 mt-16 mb-10 flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-primary flex items-center justify-center shadow-inner">
            <span className="material-symbols-outlined text-on-primary text-xl">
              person
            </span>
          </div>
          <div className="hidden xl:block">
            <p className="font-bold text-on-surface text-lg leading-tight">
              User Account
            </p>
            <p className="font-mono text-xs text-on-surface-variant font-bold uppercase tracking-wider">
              Active Session
            </p>
          </div>
        </div>
        <div className="flex flex-col gap-2">
          {NAV_ITEMS.map((item) => {
            const isActive = activeNav === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveNav(item.id)}
                className={`flex items-center gap-4 py-4 pl-6 transition-all text-left ${
                  isActive
                    ? 'text-urgent-amber font-bold border-2 border-urgent-amber/70 bg-urgent-amber/10 rounded-lg mx-2'
                    : 'text-on-surface-variant border-l-4 border-transparent hover:text-on-surface hover:bg-white/5'
                }`}
                style={isActive ? { boxShadow: '0 0 12px rgba(245,158,11,0.25)' } : undefined}
              >
                <span
                  className={`material-symbols-outlined ${isActive ? 'filled' : ''}`}
                >
                  {item.icon}
                </span>
                <span className="hidden xl:block text-lg">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Main content */}
      <main className="flex-1 ml-0 md:ml-20 xl:ml-64 pt-20 pb-8 px-6 overflow-y-auto overflow-x-hidden bg-surface-container-lowest min-h-screen">
        {activeNav === 'dashboard' && (
          <DashboardPanel
            promises={promises}
            onSelectPromise={setSelectedPromise}
            onOpenEmail={() => setActiveNav('email')}
            onOpenCalendar={() => setActiveNav('calendar')}
            onOpenBrain={() => setActiveNav('brain')}
          />
        )}
        {activeNav === 'brain' && <BrainSearchPanel />}
        {activeNav === 'promises' && <PromisesPanel promises={promises} onSelectPromise={setSelectedPromise} />}
        {activeNav === 'projects' && <ProjectsPanel />}
        {activeNav === 'transcripts' && <TranscriptsPanel />}
        {activeNav === 'email' && <EmailPanel initialEmails={preloadedEmails} />}
        {activeNav === 'calendar' && <CalendarPanel />}
        {activeNav === 'settings' && <SettingsPanel />}
      </main>

      {/* Status bar */}
      <StatusBar refreshKey={statusBarRefresh} />

      {/* Promise detail modal */}
      {selectedPromise && (
        <PromiseDetailModal
          promise={selectedPromise}
          onClose={() => setSelectedPromise(null)}
          onDone={() => handleDone(selectedPromise)}
          onSnooze={() => setSelectedPromise(null)}
          onNeverRemind={() => setSelectedPromise(null)}
        />
      )}
    </div>
  );
};

export default App;
