/**
 * IPC Handlers
 * Registers all ipcMain.handle calls for the renderer bridge.
 * Reuses exact query logic from mcp-server/src/index.ts.
 */
import { ipcMain, shell } from 'electron';
import { getDatabase } from '../services/database';
import { getRecordingStatus } from '../services/audio-capture';
import { googleApi, initiateGoogleOAuth } from '../services/google-auth';
import { startSession } from '../services/recording-pipeline';
import type {
  BrainItem,
  Person,
  Project,
  Session,
  TodayBrief,
  CalendarEvent,
  GmailMessage,
  AccountabilityQueueItem,
  RecordingStatus,
} from '../../shared/types';

/**
 * Register all IPC handlers. Call once from main.ts after app.whenReady().
 */

/* ─────────────────────────────────────────────────────────────────
   Shared calendar helper — fetches ALL calendars the Google account
   can see (including subscribed iCloud feeds, shared calendars, etc)
   and merges their events into one deduped sorted array.
───────────────────────────────────────────────────────────────── */
function mapEvent(e: Record<string, any>, calendarId = 'primary', calendarName: string | null = null): CalendarEvent {
  return {
    id: e.id || '',
    title: e.summary || 'No Title',
    start: e.start?.dateTime || e.start?.date || '',
    end: e.end?.dateTime || e.end?.date || '',
    location: e.location || null,
    meetingLink: e.hangoutLink || e.conferenceData?.entryPoints?.[0]?.uri || null,
    allDay: !e.start?.dateTime,
    calendarId,
    calendarName,
  };
}

async function fetchAllCalendarEvents(
  timeMin: string,
  timeMax: string,
  maxPerCal = 100
): Promise<CalendarEvent[]> {
  // 1. Get list of all calendars this account has access to
  const listResp = await googleApi<{ items?: Array<Record<string, any>> }>(
    `/calendar/v3/calendarList?minAccessRole=reader`
  );
  const calendars = listResp.items || [];

  if (calendars.length === 0) {
    // Fallback to primary if calendarList returns nothing
    const r = await googleApi<{ items?: Array<Record<string, any>> }>(
      `/calendar/v3/calendars/primary/events?timeMin=${encodeURIComponent(timeMin)}&timeMax=${encodeURIComponent(timeMax)}&singleEvents=true&orderBy=startTime&maxResults=${maxPerCal}`
    );
    return (r.items || []).map(e => mapEvent(e, 'primary', 'Primary'));
  }

  // 2. Fetch events from each calendar in parallel
  const results = await Promise.allSettled(
    calendars.map(async (cal) => {
      const calId = encodeURIComponent(cal.id);
      const r = await googleApi<{ items?: Array<Record<string, any>> }>(
        `/calendar/v3/calendars/${calId}/events?timeMin=${encodeURIComponent(timeMin)}&timeMax=${encodeURIComponent(timeMax)}&singleEvents=true&orderBy=startTime&maxResults=${maxPerCal}`
      );
      return (r.items || []).map(e => mapEvent(e, cal.id, cal.summary || null));
    })
  );

  // 3. Merge, deduplicate by event id, sort by start time
  const seen = new Set<string>();
  const merged: CalendarEvent[] = [];
  for (const result of results) {
    if (result.status === 'fulfilled') {
      for (const event of result.value) {
        if (event.id && !seen.has(event.id)) {
          seen.add(event.id);
          merged.push(event);
        }
      }
    }
  }
  merged.sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime());
  return merged;
}

export function registerIpcHandlers(): void {
  console.log('[ipc] handlers registered - start-session and stop-session are ready');

  // ── Brain: search (keyword split, OR logic) ──
  ipcMain.handle('brain-search', async (_event, query: string): Promise<BrainItem[]> => {
    const db = getDatabase();
    // Split into individual keywords (min 2 chars), ignore stopwords
    const STOPWORDS = new Set(['the','a','an','is','are','was','were','i','my','me','do','does','in','on','at','to','of','and','or','not','it','what','where','who','how','when']);
    const keywords = query.toLowerCase()
      .split(/[\s,?.!]+/)
      .filter(w => w.length >= 2 && !STOPWORDS.has(w));
    if (keywords.length === 0) return [];
    // Build OR query: each keyword gets its own LIKE clause
    const conditions = keywords.map(() => 'LOWER(content) LIKE ? OR LOWER(tags) LIKE ?').join(' OR ');
    const params = keywords.flatMap(k => [`%${k}%`, `%${k}%`]);
    const results = db.prepare(`
      SELECT id, type, content, speaker, source_session_id, confidence, status, created_at, due_at, resolved_at, tags
      FROM brain_items
      WHERE ${conditions}
      ORDER BY created_at DESC
      LIMIT 20
    `).all(...params) as BrainItem[];
    // Re-rank: items matching more keywords bubble to top
    return results.sort((a, b) => {
      const scoreA = keywords.filter(k => a.content.toLowerCase().includes(k)).length;
      const scoreB = keywords.filter(k => b.content.toLowerCase().includes(k)).length;
      return scoreB - scoreA;
    }).slice(0, 10);
  });

  // ── Brain: add item ──
  ipcMain.handle('brain-add-item', async (
    _event,
    type: string,
    content: string,
    confidence?: number,
    speaker?: string
  ): Promise<string> => {
    const db = getDatabase();
    const id = crypto.randomUUID();
    const now = Date.now();
    db.prepare(`
      INSERT INTO brain_items (id, type, content, speaker, confidence, status, created_at)
      VALUES (?, ?, ?, ?, ?, 'active', ?)
    `).run(id, type, content, speaker ?? null, confidence ?? 80, now);
    return id;
  });

  // ── Brain: get promises ──
  ipcMain.handle('get-promises', async (_event, status: string): Promise<BrainItem[]> => {
    const db = getDatabase();
    const now = Date.now();
    let sql: string;

    switch (status) {
      case 'active':
        sql = `SELECT * FROM brain_items WHERE type = 'PROMISE' AND status = 'active' ORDER BY created_at DESC`;
        break;
      case 'overdue':
        sql = `SELECT * FROM brain_items WHERE type = 'PROMISE' AND status = 'active' AND due_at IS NOT NULL AND due_at < ${now} ORDER BY due_at ASC`;
        break;
      case 'resolved':
        sql = `SELECT * FROM brain_items WHERE type = 'PROMISE' AND status = 'completed' ORDER BY resolved_at DESC`;
        break;
      case 'all':
      default:
        sql = `SELECT * FROM brain_items WHERE type = 'PROMISE' ORDER BY created_at DESC`;
        break;
    }

    return db.prepare(sql).all() as BrainItem[];
  });

  // ── Brain: get projects ──
  ipcMain.handle('get-projects', async (_event, status: string): Promise<Project[]> => {
    const db = getDatabase();
    let sql: string;

    if (status === 'all') {
      sql = `SELECT * FROM projects ORDER BY importance DESC, last_touched DESC`;
    } else {
      sql = `SELECT * FROM projects WHERE status = ? ORDER BY importance DESC, last_touched DESC`;
      return db.prepare(sql).all(status) as Project[];
    }

    return db.prepare(sql).all() as Project[];
  });

  // ── Projects: create ──
  ipcMain.handle('add-project', async (_event, name: string, importance: number): Promise<{ success: boolean; id: string }> => {
    const db = getDatabase();
    const id = `proj_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    db.prepare(
      `INSERT INTO projects (id, name, status, importance, last_touched, notes) VALUES (?, ?, 'active', ?, ?, NULL)`
    ).run(id, name.trim(), Math.min(4, Math.max(1, importance)), Date.now());
    return { success: true, id };
  });


  // ── Brain: get today brief ──
  ipcMain.handle('get-today-brief', async (): Promise<TodayBrief> => {
    const db = getDatabase();
    const now = Date.now();
    const twentyFourHoursAgo = now - (24 * 60 * 60 * 1000);

    const openPromises = db.prepare(
      `SELECT * FROM brain_items WHERE type = 'PROMISE' AND status = 'active' ORDER BY created_at DESC`
    ).all() as BrainItem[];

    const stalledProjects = db.prepare(
      `SELECT * FROM projects WHERE status = 'stalled' ORDER BY importance DESC`
    ).all() as Project[];

    const recentIdeas = db.prepare(
      `SELECT * FROM brain_items WHERE type = 'IDEA' AND created_at > ? ORDER BY created_at DESC LIMIT 3`
    ).all(twentyFourHoursAgo) as BrainItem[];

    let calendarEvents: CalendarEvent[] = [];
    try {
      const nowIso = new Date().toISOString();
      const endIso = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      calendarEvents = (await fetchAllCalendarEvents(nowIso, endIso, 3)).slice(0, 3);
    } catch {
      // Calendar may not be configured
    }

    return {
      open_promises: openPromises,
      stalled_projects: stalledProjects,
      next_calendar_events: calendarEvents,
      recent_ideas: recentIdeas,
    };
  });

  // ── Brain: get person ──
  ipcMain.handle('get-person', async (_event, name: string): Promise<Person | null> => {
    const db = getDatabase();
    const person = db.prepare(
      `SELECT * FROM people WHERE name LIKE ? LIMIT 1`
    ).get(`%${name}%`) as Person | undefined;
    return person || null;
  });

  // ── Brain: mark resolved ──
  ipcMain.handle('mark-resolved', async (_event, id: string): Promise<boolean> => {
    const db = getDatabase();
    const now = Date.now();

    // Try brain_items first
    const brainResult = db.prepare(
      `UPDATE brain_items SET status = 'completed', resolved_at = ? WHERE id = ? AND status != 'completed'`
    ).run(now, id);

    if (brainResult.changes > 0) return true;

    // Try accountability_log
    const accountResult = db.prepare(
      `UPDATE accountability_log SET acknowledged = 1 WHERE id = ? AND acknowledged = 0`
    ).run(id);

    return accountResult.changes > 0;
  });

  // ── Brain: get sessions ──
  ipcMain.handle('get-sessions', async (_event, limit: number): Promise<Session[]> => {
    const db = getDatabase();
    return db.prepare(
      `SELECT * FROM sessions ORDER BY started_at DESC LIMIT ?`
    ).all(limit) as Session[];
  });

  // ── Brain: get accountability queue ──
  ipcMain.handle('get-accountability-queue', async (): Promise<AccountabilityQueueItem[]> => {
    const db = getDatabase();
    const now = Date.now();
    const twentyFourHoursAgo = now - (24 * 60 * 60 * 1000);
    const fortyEightHoursAgo = now - (48 * 60 * 60 * 1000);
    const queue: AccountabilityQueueItem[] = [];

    // PROMISE_REMINDER: active promises older than 48h, not fired in last 24h
    const overduePromises = db.prepare(`
      SELECT bi.id, bi.content, bi.created_at, bi.due_at
      FROM brain_items bi
      WHERE bi.type = 'PROMISE' AND bi.status = 'active' AND bi.created_at < ?
      AND bi.id NOT IN (
        SELECT REPLACE(al.content, 'promise:', '') FROM accountability_log al
        WHERE al.type = 'promise_reminder' AND al.fired_at > ?
      )
    `).all(fortyEightHoursAgo, twentyFourHoursAgo) as any[];

    for (const p of overduePromises) {
      const daysAgo = Math.floor((now - p.created_at) / (24 * 60 * 60 * 1000));
      queue.push({
        trigger: 'PROMISE_REMINDER',
        item_id: p.id,
        message: `You promised. ${daysAgo} days ago. "${p.content.substring(0, 60)}"`,
        priority: 'high',
      });
    }

    // PROJECT_DRIFT: active projects not touched in importance*2 days
    const activeProjects = db.prepare(
      `SELECT * FROM projects WHERE status = 'active'`
    ).all() as any[];

    for (const proj of activeProjects) {
      const importance = proj.importance || 3;
      const driftThreshold = importance * 2 * 24 * 60 * 60 * 1000;
      if (proj.last_touched && (now - proj.last_touched) > driftThreshold) {
        const daysStale = Math.floor((now - proj.last_touched) / (24 * 60 * 60 * 1000));
        queue.push({
          trigger: 'PROJECT_DRIFT',
          item_id: proj.id,
          message: `${proj.name}. ${daysStale} days. You said it was important.`,
          priority: 'medium',
        });
      }
    }

    // SPIRAL_DETECTOR: 2+ new ideas from different projects in 24h, while 3+ active projects
    const recentIdeas = db.prepare(`
      SELECT tags FROM brain_items
      WHERE type = 'IDEA' AND created_at > ?
    `).all(twentyFourHoursAgo) as any[];

    const uniqueProjectTags = new Set(recentIdeas.map((i: any) => i.tags).filter(Boolean));
    if (uniqueProjectTags.size >= 2 && activeProjects.length >= 3) {
      queue.push({
        trigger: 'SPIRAL_DETECTOR',
        message: `New idea detected. You have ${activeProjects.length} active projects. Log it or start it.`,
        priority: 'low',
      });
    }

    return queue;
  });

  // ── Gmail: get messages ──
  ipcMain.handle('gmail-messages', async (
    _event,
    query?: string,
    limit?: number
  ): Promise<GmailMessage[]> => {
    const maxResults = limit || 10;
    const q = query || 'in:inbox';

    try {
      const listResponse = await googleApi<{ messages?: Array<{ id: string; threadId: string }> }>(
        `/gmail/v1/users/me/messages?q=${encodeURIComponent(q)}&maxResults=${maxResults}`
      );

      if (!listResponse.messages || listResponse.messages.length === 0) {
        return [];
      }

      // Fetch each message's metadata
      const messages: GmailMessage[] = [];
      for (const msg of listResponse.messages) {
        try {
          const detail = await googleApi<{
            id: string;
            threadId: string;
            snippet: string;
            labelIds?: string[];
            payload?: {
              headers?: Array<{ name: string; value: string }>;
            };
          }>(`/gmail/v1/users/me/messages/${msg.id}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`);

          const headers = detail.payload?.headers || [];
          const getHeader = (name: string) => headers.find((h) => h.name === name)?.value || '';

          messages.push({
            id: detail.id,
            threadId: detail.threadId,
            subject: getHeader('Subject'),
            from: getHeader('From'),
            snippet: detail.snippet || '',
            date: getHeader('Date'),
            unread: (detail.labelIds || []).includes('UNREAD'),
          });
        } catch {
          // Skip individual message failures
        }
      }

      return messages;
    } catch (err) {
      console.error('[ipc] Gmail fetch failed:', err);
      return [];
    }
  });

  // ── Calendar: get today ──
  ipcMain.handle('calendar-today', async (): Promise<CalendarEvent[]> => {
    try {
      const now = new Date();
      const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
      const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).toISOString();

      return await fetchAllCalendarEvents(startOfDay, endOfDay);
    } catch (err) {
      console.error('[ipc] Calendar today fetch failed:', err);
      return [];
    }
  });

  // ── Calendar: get upcoming ──
  ipcMain.handle('calendar-upcoming', async (_event, days?: number): Promise<CalendarEvent[]> => {
    try {
      const now = new Date();
      const futureDate = new Date(now.getTime() + (days || 7) * 24 * 60 * 60 * 1000);

      return await fetchAllCalendarEvents(now.toISOString(), futureDate.toISOString());
    } catch (err) {
      console.error('[ipc] Calendar upcoming fetch failed:', err);
      return [];
    }
  });

  // ── Recording: get status ──
  ipcMain.handle('recording-status', async (): Promise<RecordingStatus> => {
    return getRecordingStatus();
  });

  // ── Shell: open external URL ──
  ipcMain.handle('open-external', (_event, url: string) => shell.openExternal(url));

  // ── Recording: start session ──
  ipcMain.handle('start-session', async (_event, mode: string) => {
    const db = getDatabase();
    return startSession(db, mode as any);
  });

  // ── Recording: stop session ──
  ipcMain.handle('stop-session', async () => {
    const db = getDatabase();
    const { loadEnv, getAnthropicApiKey } = await import('../services/env');
    loadEnv();
    const apiKey = (() => { try { return getAnthropicApiKey(); } catch { return ''; } })();
    const { stopSession } = await import('../services/recording-pipeline');
    const result = await stopSession(db, apiKey);

    if (result.success && result.result?.items) {
      const people = result.result.items.filter((i: any) => i.type === 'PERSON');
      for (const person of people) {
        const existing = db.prepare('SELECT id FROM people WHERE name = ?').get(person.content);
        if (!existing) {
          db.prepare(`
            INSERT INTO people (id, name, notes, promise_count)
            VALUES (?, ?, ?, 0)
          `).run(crypto.randomUUID(), person.content, person.tags || null);
        }
      }
    }

    return result;
  });

  // ── Stats ──
  ipcMain.handle('get-stats', async () => {
    const db = getDatabase();
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const total = (db.prepare('SELECT COUNT(*) as c FROM brain_items WHERE status = ?').get('active') as any).c;
    const today = (db.prepare('SELECT COUNT(*) as c FROM brain_items WHERE created_at > ?').get(startOfDay.getTime()) as any).c;
    const lastSession = db.prepare('SELECT started_at FROM sessions ORDER BY started_at DESC LIMIT 1').get() as any;
    return { totalItems: total, newToday: today, lastSessionAt: lastSession?.started_at || null };
  });

  // ── Sessions: delete ──
  ipcMain.handle('delete-session', async (_event, sessionId: string) => {
    const db = getDatabase();
    db.prepare('DELETE FROM sessions WHERE id = ?').run(sessionId);
    return { success: true };
  });

  // ── Sessions: unextracted ──
  ipcMain.handle('get-unextracted-sessions', async () => {
    const db = getDatabase();
    return db.prepare(`
      SELECT s.id, s.transcript, s.started_at, s.mode
      FROM sessions s
      WHERE s.transcript IS NOT NULL
      AND LENGTH(s.transcript) > 10
      AND s.id NOT IN (
        SELECT DISTINCT source_session_id FROM brain_items
        WHERE source_session_id IS NOT NULL
      )
      ORDER BY s.started_at DESC
      LIMIT 10
    `).all();
  });

  // ── Gmail: get full message ──
  ipcMain.handle('gmail-get-message', async (_event, messageId: string) => {
    try {
      const detail = await googleApi<any>(
        `/gmail/v1/users/me/messages/${messageId}?format=full`
      );
      const extractBody = (payload: any): { body: string; isHtml: boolean } => {
        if (!payload) return { body: '', isHtml: false };
        if (payload.mimeType === 'text/html' && payload.body?.data) {
          return { body: Buffer.from(payload.body.data, 'base64').toString('utf8'), isHtml: true };
        }
        if (payload.mimeType === 'text/plain' && payload.body?.data) {
          return { body: Buffer.from(payload.body.data, 'base64').toString('utf8'), isHtml: false };
        }
        if (payload.parts) {
          const html = payload.parts.find((p: any) => p.mimeType === 'text/html');
          if (html?.body?.data) return { body: Buffer.from(html.body.data, 'base64').toString('utf8'), isHtml: true };
          const plain = payload.parts.find((p: any) => p.mimeType === 'text/plain');
          if (plain?.body?.data) return { body: Buffer.from(plain.body.data, 'base64').toString('utf8'), isHtml: false };
          for (const part of payload.parts) {
            const result = extractBody(part);
            if (result.body) return result;
          }
        }
        return { body: '', isHtml: false };
      };
      const headers = detail.payload?.headers || [];
      const getHeader = (name: string) => headers.find((h: any) => h.name === name)?.value || '';
      return {
        id: detail.id,
        threadId: detail.threadId,
        subject: getHeader('Subject'),
        from: getHeader('From'),
        to: getHeader('To'),
        date: getHeader('Date'),
        replyTo: getHeader('Reply-To') || getHeader('From'),
        ...(() => { const { body, isHtml } = extractBody(detail.payload); return { body, bodyIsHtml: isHtml }; })(),
        snippet: detail.snippet || '',
        unread: (detail.labelIds || []).includes('UNREAD'),
        labelIds: detail.labelIds || [],
      };
    } catch (err) {
      console.error('[ipc] gmail-get-message failed:', err);
      return null;
    }
  });

  // ── Gmail: send message ──
  ipcMain.handle('gmail-send-message', async (_event, opts: {
    to: string;
    subject: string;
    body: string;
    threadId?: string;
    replyToMessageId?: string;
  }) => {
    try {
      const { to, subject, body, threadId, replyToMessageId } = opts;
      const headers = [
        `To: ${to}`,
        `Subject: ${subject}`,
        'Content-Type: text/plain; charset=utf-8',
        'MIME-Version: 1.0',
      ];
      if (replyToMessageId) {
        headers.push(`In-Reply-To: ${replyToMessageId}`);
        headers.push(`References: ${replyToMessageId}`);
      }
      const raw = headers.join('\r\n') + '\r\n\r\n' + body;
      const encoded = Buffer.from(raw).toString('base64')
        .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      const payload: any = { raw: encoded };
      if (threadId) payload.threadId = threadId;
      await googleApi('/gmail/v1/users/me/messages/send', 'POST', payload);
      return { success: true };
    } catch (err: any) {
      console.error('[ipc] gmail-send-message failed:', err);
      return { success: false, error: err.message };
    }
  });

  // ── Gmail: trash message ──
  ipcMain.handle('gmail-trash-message', async (_event, messageId: string) => {
    try {
      await googleApi(`/gmail/v1/users/me/messages/${messageId}/trash`, 'POST');
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  });

  // ── Gmail: mark read ──
  ipcMain.handle('gmail-mark-read', async (_event, messageId: string) => {
    try {
      await googleApi(`/gmail/v1/users/me/messages/${messageId}/modify`, 'POST', {
        removeLabelIds: ['UNREAD']
      });
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  });

  // ── Calendar: create event ──
  ipcMain.handle('calendar-create-event', async (_event, opts: {
    title: string;
    start: string;
    end: string;
    allDay?: boolean;
    description?: string;
  }) => {
    try {
      const body: Record<string, unknown> = {
        summary: opts.title,
        description: opts.description || undefined,
      };
      if (opts.allDay) {
        body.start = { date: opts.start.substring(0, 10) };
        body.end = { date: opts.end.substring(0, 10) };
      } else {
        body.start = { dateTime: opts.start };
        body.end = { dateTime: opts.end };
      }
      const created = await googleApi<Record<string, any>>(
        '/calendar/v3/calendars/primary/events',
        'POST',
        body
      );
      return { success: true, event: mapEvent(created, 'primary', null) };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  });

  // ── Calendar: delete event ──
  ipcMain.handle('calendar-delete-event', async (_event, calendarId: string, eventId: string) => {
    try {
      const calId = encodeURIComponent(calendarId);
      await googleApi(`/calendar/v3/calendars/${calId}/events/${eventId}`, 'DELETE');
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  });

  // ── Recording: set mode ──
  ipcMain.handle('set-recording-mode', async (_event, mode: string) => {
    const { setMode } = await import('../services/audio-capture');
    setMode(mode as any);
    return { success: true };
  });

  // ── Google Auth ──
  ipcMain.handle('google-auth-start', async () => {
    return initiateGoogleOAuth();
  });

  console.log('[ipc] All handlers registered');
}
