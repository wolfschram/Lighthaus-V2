import React, { useState, useCallback, useRef, useEffect } from 'react';

/* ── Types ── */

interface SearchResult {
  id: string;
  type: string;
  icon: string;
  iconColor: string;
  typeLabel: string;
  title: string;
  snippet: string;
}

/* ── Helpers ── */

function typeToDisplay(type: string): { icon: string; iconColor: string; typeLabel: string } {
  switch (type) {
    case 'PROMISE':
      return { icon: 'verified', iconColor: 'text-secondary', typeLabel: 'Promise Match' };
    case 'IDEA':
      return { icon: 'lightbulb', iconColor: 'text-tertiary', typeLabel: 'Idea' };
    case 'TASK':
      return { icon: 'task_alt', iconColor: 'text-primary', typeLabel: 'Task' };
    case 'MEMORY':
      return { icon: 'psychology', iconColor: 'text-primary', typeLabel: 'Memory' };
    case 'PERSON':
      return { icon: 'person', iconColor: 'text-secondary', typeLabel: 'Person' };
    case 'INSIGHT':
      return { icon: 'lightbulb', iconColor: 'text-tertiary', typeLabel: 'Insight' };
    case 'QUESTION':
      return { icon: 'help', iconColor: 'text-on-surface-variant', typeLabel: 'Question' };
    default:
      return { icon: 'description', iconColor: 'text-primary', typeLabel: type };
  }
}

/* ── Ingest types ── */

interface IngestStatus {
  active: boolean;
  message: string;
  type: 'idle' | 'processing' | 'success' | 'error';
}

const ACCEPTED_EXTENSIONS = [
  '.md', '.markdown', '.txt', '.pdf', '.docx', '.doc',
  '.pptx', '.ppt', '.xlsx', '.xls', '.html', '.htm',
  '.eml', '.mbox', '.mp3', '.m4a', '.wav', '.ogg', '.zip',
];

/* ── Component ── */

const BrainSearchPanel: React.FC = () => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [ingestStatus, setIngestStatus] = useState<IngestStatus>({
    active: false, message: '', type: 'idle',
  });
  const dropRef = useRef<HTMLDivElement>(null);

  const handleSearch = useCallback(async () => {
    if (!query.trim() || !window.lighthaus) return;

    setLoading(true);
    try {
      const items = await window.lighthaus.brain.search(query.trim());
      setResults(items.map((item: any) => {
        const display = typeToDisplay(item.type);
        return {
          id: item.id,
          type: item.type,
          ...display,
          title: item.content.length > 60 ? item.content.substring(0, 60) + '...' : item.content,
          snippet: item.content,
        };
      }));
      setSearched(true);
    } catch {
      setResults([]);
      setSearched(true);
    }
    setLoading(false);
  }, [query]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') handleSearch();
  };

  // ── Drop zone handlers ──

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(false);
  }, []);

  const handleDrop = useCallback(async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(false);

    if (!window.lighthaus?.ingest) return;

    const files = e.dataTransfer.files;
    if (files.length === 0) return;

    const filePaths = Array.from(files).map((f: any) => f.path).filter(Boolean);
    if (filePaths.length === 0) return;

    setIngestStatus({ active: true, message: `Processing ${filePaths.length} file(s)...`, type: 'processing' });

    try {
      const results = await window.lighthaus.ingest.files(filePaths);
      const totalItems = results.reduce((sum: number, r: any) => sum + (r.itemsInserted || 0), 0);
      const failures = results.filter((r: any) => !r.success);

      if (failures.length > 0 && failures.length === results.length) {
        setIngestStatus({
          active: true,
          message: `Failed: ${failures[0].filename} — ${failures[0].error}`,
          type: 'error',
        });
      } else {
        const msg = `${totalItems} item(s) extracted from ${results.length - failures.length} file(s)`;
        setIngestStatus({ active: true, message: msg, type: 'success' });
      }
    } catch (err: any) {
      setIngestStatus({ active: true, message: `Error: ${err.message}`, type: 'error' });
    }

    // Clear status after 5 seconds
    setTimeout(() => setIngestStatus({ active: false, message: '', type: 'idle' }), 5000);
  }, []);

  // ── URL paste handler ──
  useEffect(() => {
    const handlePaste = async (e: ClipboardEvent) => {
      const text = e.clipboardData?.getData('text/plain')?.trim();
      if (!text || !window.lighthaus?.ingest) return;

      // Check if pasted text is a URL
      if (text.startsWith('http://') || text.startsWith('https://')) {
        setIngestStatus({ active: true, message: `Ingesting URL...`, type: 'processing' });

        try {
          const result = await window.lighthaus.ingest.url(text);
          if (result.success) {
            setIngestStatus({
              active: true,
              message: `${result.itemsInserted} item(s) extracted from URL`,
              type: 'success',
            });
          } else {
            setIngestStatus({
              active: true,
              message: `URL failed: ${result.error}`,
              type: 'error',
            });
          }
        } catch (err: any) {
          setIngestStatus({ active: true, message: `Error: ${err.message}`, type: 'error' });
        }

        setTimeout(() => setIngestStatus({ active: false, message: '', type: 'idle' }), 5000);
      }
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, []);

  const displayQuery = query || 'Search your brain...';

  return (
    <section className="flex flex-col gap-6">
      {/* Section header */}
      <div className="flex justify-between items-end border-b-2 border-outline pb-2">
        <h2 className="font-heading text-3xl font-bold text-on-surface">
          Brain Search
        </h2>
        <span className="material-symbols-outlined text-primary">
          search_insights
        </span>
      </div>

      {/* Search input */}
      <div className="relative">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="ASK A QUESTION..."
          className="w-full bg-surface panel-border rounded-xl font-bold text-base p-5 focus:ring-4 focus:ring-primary/20 focus:border-primary outline-none placeholder:text-on-surface-variant/50 text-on-surface"
        />
        <button
          onClick={handleSearch}
          className="absolute right-5 top-1/2 -translate-y-1/2"
        >
          <span className="material-symbols-outlined text-primary text-2xl">
            search
          </span>
        </button>
      </div>

      {/* Results */}
      <div className="flex-1 bg-surface rounded-xl panel-border flex flex-col overflow-hidden">
        <div className="p-4 bg-surface-container border-b-2 border-outline flex justify-between items-center">
          <span className="font-mono text-xs font-bold text-primary uppercase tracking-widest">
            {searched ? `Results for: ${query}` : displayQuery}
          </span>
          <span className="material-symbols-outlined text-on-surface-variant cursor-pointer">
            filter_alt
          </span>
        </div>
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {loading ? (
            <p className="text-sm text-on-surface-variant font-mono">Searching...</p>
          ) : searched && results.length === 0 ? (
            <p className="text-sm text-on-surface-variant font-mono">No results found</p>
          ) : (
            results.map((result) => {
              const borderHover =
                result.type === 'IDEA' || result.type === 'INSIGHT'
                  ? 'hover:border-tertiary'
                  : result.type === 'PROMISE'
                    ? 'hover:border-secondary'
                    : 'hover:border-primary';

              return (
                <div
                  key={result.id}
                  className={`p-5 rounded-xl bg-background border-2 border-outline ${borderHover} transition-all cursor-pointer`}
                >
                  <div className="flex items-center gap-3 mb-3">
                    <span
                      className={`material-symbols-outlined ${result.iconColor}`}
                    >
                      {result.icon}
                    </span>
                    <p
                      className={`font-mono text-xs font-bold uppercase tracking-widest ${result.iconColor}`}
                    >
                      {result.typeLabel}
                    </p>
                  </div>
                  <p className="text-lg font-bold text-on-surface mb-2">
                    {result.title}
                  </p>
                  <p className="text-base text-on-surface-variant leading-relaxed">
                    {result.snippet}
                  </p>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Ingest drop zone */}
      <div
        ref={dropRef}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`rounded-xl border-2 border-dashed p-5 text-center transition-all cursor-pointer ${
          dragOver
            ? 'border-primary bg-primary/10'
            : 'border-outline bg-surface hover:border-on-surface-variant'
        }`}
        onClick={() => window.lighthaus?.ingest?.dialog()}
      >
        {ingestStatus.active ? (
          <div className={`font-mono text-sm font-bold ${
            ingestStatus.type === 'success' ? 'text-green-400' :
            ingestStatus.type === 'error' ? 'text-red-400' :
            'text-primary'
          }`}>
            {ingestStatus.type === 'processing' && (
              <span className="inline-block animate-pulse mr-2">●</span>
            )}
            {ingestStatus.message}
          </div>
        ) : (
          <>
            <span className="material-symbols-outlined text-on-surface-variant text-3xl mb-2 block">
              upload_file
            </span>
            <p className="font-mono text-xs font-bold text-on-surface-variant uppercase tracking-widest">
              Drop files here or click to browse
            </p>
            <p className="font-mono text-xs text-on-surface-variant/50 mt-1">
              {dragOver
                ? 'Release to ingest'
                : 'md, pdf, docx, pptx, xlsx, html, eml, audio, zip, or paste a URL'}
            </p>
          </>
        )}
      </div>
    </section>
  );
};

export default BrainSearchPanel;
