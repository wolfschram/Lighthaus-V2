import React, { useState, useEffect, useCallback, useRef } from 'react';

interface Email {
  id: string;
  threadId: string;
  subject: string;
  from: string;
  to?: string;
  snippet: string;
  date: string;
  unread: boolean;
  replyTo?: string;
  body?: string;
  bodyIsHtml?: boolean;
}

type ComposeMode = 'none' | 'new' | 'reply' | 'forward';

// Intercept all link clicks in the HTML iframe and open via shell.openExternal
const EmailBodyHtml: React.FC<{ html: string }> = ({ html }) => {
  const ref = useRef<HTMLDivElement>(null);

  // Inject dark-mode reset CSS + open all links externally
  const wrapped = `
    <html><head><style>
      * { box-sizing: border-box; }
      body {
        font-family: -apple-system, BlinkMacSystemFont, 'Atkinson Hyperlegible', sans-serif;
        font-size: 13px;
        line-height: 1.65;
        color: #cdd6f4;
        background: transparent;
        margin: 0;
        padding: 0;
        word-break: break-word;
        overflow-wrap: break-word;
      }
      a { color: #82cfff; text-decoration: underline; cursor: pointer; }
      img { max-width: 100%; height: auto; }
      table { max-width: 100%; width: 100% !important; }
      td, th { padding: 4px 8px; }
      blockquote { border-left: 3px solid #82cfff40; margin: 8px 0; padding-left: 12px; color: #888; }
      pre, code { background: #1e1e2e; padding: 2px 6px; border-radius: 4px; font-size: 12px; }
      hr { border: none; border-top: 1px solid #333; margin: 12px 0; }
      /* Hide tracking pixels and spacer images */
      img[width="1"], img[height="1"] { display: none !important; }
    </style></head>
    <body>${html}</body></html>
  `;

  useEffect(() => {
    const div = ref.current;
    if (!div) return;
    const handleClick = (e: MouseEvent) => {
      const target = (e.target as HTMLElement).closest('a');
      if (!target) return;
      e.preventDefault();
      const href = target.getAttribute('href');
      if (href && (href.startsWith('http://') || href.startsWith('https://') || href.startsWith('mailto:'))) {
        window.lighthaus?.shell?.openExternal(href);
      }
    };
    div.addEventListener('click', handleClick);
    return () => div.removeEventListener('click', handleClick);
  }, [html]);

  return (
    <div
      ref={ref}
      className="email-html-body"
      dangerouslySetInnerHTML={{ __html: wrapped }}
      style={{ fontSize: 13, lineHeight: 1.65 }}
    />
  );
};

// Plain text body — detect URLs and render as clickable chips
const EmailBodyPlain: React.FC<{ text: string }> = ({ text }) => {
  const URL_RE = /(https?:\/\/[^\s<>"]+)/g;
  const parts = text.split(URL_RE);
  return (
    <div className="text-sm text-on-surface leading-relaxed font-sans whitespace-pre-wrap break-words">
      {parts.map((part, i) => {
        if (URL_RE.test(part)) {
          URL_RE.lastIndex = 0;
          // Truncate display of very long URLs
          const display = part.length > 60 ? part.slice(0, 57) + '...' : part;
          return (
            <button
              key={i}
              onClick={() => window.lighthaus?.shell?.openExternal(part)}
              className="inline-flex items-center gap-1 px-2 py-0.5 mx-0.5 rounded bg-primary/10 border border-primary/20 text-primary hover:bg-primary/20 hover:border-primary/40 transition-all font-mono text-xs"
              title={part}
            >
              <span className="material-symbols-outlined text-xs" style={{ fontSize: 12 }}>open_in_new</span>
              {display}
            </button>
          );
        }
        return <span key={i}>{part}</span>;
      })}
    </div>
  );
};

interface EmailPanelProps { initialEmails?: Email[]; }

const EmailPanel: React.FC<EmailPanelProps> = ({ initialEmails }) => {
  const [emails, setEmails] = useState<Email[]>(initialEmails || []);
  const [selected, setSelected] = useState<Email | null>(null);
  const [fullEmail, setFullEmail] = useState<Email | null>(null);
  const [loading, setLoading] = useState(!initialEmails?.length);
  const [loadingBody, setLoadingBody] = useState(false);
  const [error, setError] = useState(false);
  const [composeMode, setComposeMode] = useState<ComposeMode>('none');
  const [composeTo, setComposeTo] = useState('');
  const [composeSubject, setComposeSubject] = useState('');
  const [composeBody, setComposeBody] = useState('');
  const [sending, setSending] = useState(false);
  const [sendFeedback, setSendFeedback] = useState('');

  const loadEmails = useCallback(async () => {
    if (!window.lighthaus) return;
    try {
      const msgs = await window.lighthaus.gmail.getMessages(undefined, 25);
      if (msgs.length > 0) setEmails(msgs);
      else setError(true);
    } catch { setError(true); }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!initialEmails?.length) loadEmails();
  }, [loadEmails, initialEmails]);

  const selectEmail = async (email: Email) => {
    setSelected(email);
    setFullEmail(null);
    setComposeMode('none');
    setLoadingBody(true);
    try {
      const full = await window.lighthaus.gmail.getMessage(email.id);
      if (full) {
        setFullEmail(full);
        if (email.unread) {
          await window.lighthaus.gmail.markRead(email.id);
          setEmails(prev => prev.map(e => e.id === email.id ? { ...e, unread: false } : e));
        }
      }
    } catch {}
    setLoadingBody(false);
  };

  const startReply = () => {
    if (!fullEmail) return;
    setComposeTo(fullEmail.replyTo || fullEmail.from);
    setComposeSubject(`Re: ${fullEmail.subject.replace(/^Re:\s*/i, '')}`);
    setComposeBody(`\n\n---\nOn ${fullEmail.date}, ${fullEmail.from} wrote:\n${fullEmail.body?.substring(0, 500) || fullEmail.snippet}`);
    setComposeMode('reply');
  };

  const startForward = () => {
    if (!fullEmail) return;
    setComposeTo('');
    setComposeSubject(`Fwd: ${fullEmail.subject.replace(/^Fwd:\s*/i, '')}`);
    setComposeBody(`\n\n---\nForwarded message:\nFrom: ${fullEmail.from}\nDate: ${fullEmail.date}\nSubject: ${fullEmail.subject}\n\n${fullEmail.body?.substring(0, 1000) || fullEmail.snippet}`);
    setComposeMode('forward');
  };

  const startNew = () => {
    setComposeTo('');
    setComposeSubject('');
    setComposeBody('');
    setComposeMode('new');
  };

  const sendEmail = async () => {
    if (!composeTo.trim() || !composeSubject.trim()) {
      setSendFeedback('To and Subject are required.');
      return;
    }
    setSending(true);
    setSendFeedback('Sending...');
    try {
      const result = await window.lighthaus.gmail.sendMessage({
        to: composeTo,
        subject: composeSubject,
        body: composeBody,
        threadId: composeMode === 'reply' && fullEmail ? fullEmail.threadId : undefined,
        replyToMessageId: composeMode === 'reply' && fullEmail ? fullEmail.id : undefined,
      });
      if (result.success) {
        setSendFeedback('Sent.');
        setTimeout(() => { setComposeMode('none'); setSendFeedback(''); }, 1500);
      } else {
        setSendFeedback('Failed: ' + result.error);
      }
    } catch (err: any) {
      setSendFeedback('Error: ' + err.message);
    }
    setSending(false);
  };

  const trashEmail = async (email: Email) => {
    if (!window.lighthaus) return;
    await window.lighthaus.gmail.trashMessage(email.id);
    setEmails(prev => prev.filter(e => e.id !== email.id));
    if (selected?.id === email.id) { setSelected(null); setFullEmail(null); }
  };

  const displayEmail = fullEmail || selected;

  return (
    <section className="flex gap-6 h-full min-h-0">
      {/* Email list */}
      <div className="w-72 flex flex-col gap-3 flex-shrink-0 min-w-0">
        <div className="flex justify-between items-center pb-2">
          <h2 className="font-heading text-3xl font-bold text-on-surface">Inbox</h2>
          <button onClick={startNew} className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-primary hover:brightness-110 transition-all">
            <span className="material-symbols-outlined text-on-primary text-sm">edit</span>
            <span className="font-mono text-xs font-bold uppercase text-on-primary">Compose</span>
          </button>
        </div>
        <div className="flex-1 overflow-y-auto flex flex-col gap-2">
          {loading && <p className="font-mono text-sm text-on-surface-variant p-4">Loading...</p>}
          {error && <p className="font-mono text-sm text-on-surface-variant p-4">Connect Gmail in Settings.</p>}
          {emails.map(email => (
            <div
              key={email.id}
              onClick={() => selectEmail(email)}
              className={`p-3 rounded-xl cursor-pointer transition-all group relative ${
                selected?.id === email.id
                  ? 'bg-surface-container-high border-2 border-urgent-amber/80 shadow-[0_0_14px_rgba(245,158,11,0.3)]'
                  : 'bg-surface-container-low border-2 border-urgent-amber/30 hover:border-urgent-amber/65 hover:shadow-[0_0_12px_rgba(245,158,11,0.2)]'
              }`}
            >
              <div className="flex justify-between items-start mb-0.5">
                <p className={`text-xs font-bold truncate max-w-[180px] ${email.unread ? 'text-primary' : 'text-on-surface-variant'}`}>
                  {email.from.replace(/<[^>]+>/, '').trim()}
                </p>
                <div className="flex items-center gap-1">
                  {email.unread && <span className="w-1.5 h-1.5 rounded-full bg-primary flex-shrink-0" />}
                  <button
                    onClick={(e) => { e.stopPropagation(); trashEmail(email); }}
                    className="opacity-0 group-hover:opacity-100 text-on-surface-variant hover:text-error transition-all"
                  >
                    <span className="material-symbols-outlined text-sm">delete</span>
                  </button>
                </div>
              </div>
              <p className={`text-sm truncate ${email.unread ? 'font-bold text-on-surface' : 'text-on-surface'}`}>
                {email.subject}
              </p>
              <p className="text-xs text-on-surface-variant truncate mt-0.5 max-w-full overflow-hidden">{email.snippet}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Email detail + compose */}
      <div className="flex-1 bg-surface rounded-xl panel-border flex flex-col min-h-0 overflow-hidden">
        {composeMode !== 'none' ? (
          <div className="flex flex-col gap-4 p-6 h-full">
            <div className="flex justify-between items-center">
              <p className="font-mono text-xs text-primary font-bold uppercase tracking-widest">
                {composeMode === 'reply' ? 'Reply' : composeMode === 'forward' ? 'Forward' : 'New Message'}
              </p>
              <button onClick={() => setComposeMode('none')} className="text-on-surface-variant hover:text-on-surface">
                <span className="material-symbols-outlined text-sm">close</span>
              </button>
            </div>
            <input
              value={composeTo}
              onChange={e => setComposeTo(e.target.value)}
              placeholder="To"
              className="bg-surface-container rounded-lg px-4 py-2 text-sm text-on-surface font-mono outline-none focus:ring-2 focus:ring-primary/30 border border-outline"
            />
            <input
              value={composeSubject}
              onChange={e => setComposeSubject(e.target.value)}
              placeholder="Subject"
              className="bg-surface-container rounded-lg px-4 py-2 text-sm text-on-surface font-mono outline-none focus:ring-2 focus:ring-primary/30 border border-outline"
            />
            <textarea
              value={composeBody}
              onChange={e => setComposeBody(e.target.value)}
              placeholder="Write your message..."
              className="flex-1 bg-surface-container rounded-lg px-4 py-3 text-sm text-on-surface font-sans outline-none focus:ring-2 focus:ring-primary/30 border border-outline resize-none leading-relaxed"
            />
            <div className="flex items-center gap-3">
              <button
                onClick={sendEmail}
                disabled={sending}
                className="flex items-center gap-2 px-5 py-2 rounded-lg bg-primary hover:brightness-110 transition-all disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-on-primary text-sm">send</span>
                <span className="font-mono text-sm font-bold uppercase text-on-primary">Send</span>
              </button>
              {sendFeedback && <p className="font-mono text-xs text-on-surface-variant">{sendFeedback}</p>}
            </div>
          </div>
        ) : displayEmail ? (
          <div className="flex flex-col h-full min-h-0">
            {/* Header */}
            <div className="p-5 border-b border-outline flex-shrink-0">
              <h3 className="font-heading text-xl font-bold text-on-surface mb-2 leading-tight">{displayEmail.subject}</h3>
              <div className="flex flex-col gap-0.5 mb-3">
                <p className="font-mono text-xs text-on-surface-variant">
                  <span className="text-primary">FROM</span> {displayEmail.from}
                </p>
                {displayEmail.to && (
                  <p className="font-mono text-xs text-on-surface-variant">
                    <span className="text-primary">TO</span> {displayEmail.to}
                  </p>
                )}
                <p className="font-mono text-xs text-on-surface-variant">
                  <span className="text-primary">DATE</span> {displayEmail.date}
                </p>
              </div>
              <div className="flex gap-2">
                <button onClick={startReply} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-container border border-outline hover:border-primary transition-all">
                  <span className="material-symbols-outlined text-primary text-sm">reply</span>
                  <span className="font-mono text-xs font-bold uppercase text-on-surface">Reply</span>
                </button>
                <button onClick={startForward} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-container border border-outline hover:border-primary transition-all">
                  <span className="material-symbols-outlined text-primary text-sm">forward</span>
                  <span className="font-mono text-xs font-bold uppercase text-on-surface">Forward</span>
                </button>
                <button onClick={() => trashEmail(displayEmail)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-container border border-outline hover:border-error hover:text-error transition-all">
                  <span className="material-symbols-outlined text-sm">delete</span>
                  <span className="font-mono text-xs font-bold uppercase">Delete</span>
                </button>
              </div>
            </div>
            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5 min-h-0">
              {loadingBody ? (
                <p className="font-mono text-sm text-on-surface-variant">Loading message...</p>
              ) : fullEmail?.bodyIsHtml && fullEmail?.body ? (
                <EmailBodyHtml html={fullEmail.body} />
              ) : (
                <EmailBodyPlain text={fullEmail?.body || displayEmail.snippet} />
              )}
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-center h-full">
            <p className="font-mono text-sm text-on-surface-variant">Select an email to read</p>
          </div>
        )}
      </div>
    </section>
  );
};

export default EmailPanel;
