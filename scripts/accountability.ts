/**
 * Accountability Engine
 * Runs all 6 trigger checks, fires macOS notifications, logs to accountability_log.
 * Executed via launchd or manually.
 *
 * Tone rule: Direct. Dry. No softening. No "Hey Wolf!". No exclamation marks.
 */
import Database from 'better-sqlite3';
import * as sqliteVec from 'sqlite-vec';
import { execSync } from 'child_process';
import * as path from 'path';
import * as fs from 'fs';
import * as os from 'os';
import * as https from 'https';
import { randomUUID } from 'crypto';

const DB_DIR = path.join(os.homedir(), 'Lighthaus');
const DB_PATH = path.join(DB_DIR, 'lighthaus.db');
const CONFIG_DIR = path.join(os.homedir(), 'Library', 'Application Support', 'lighthaus');
const TOKENS_PATH = path.join(CONFIG_DIR, 'google-tokens.json');

// ─────────────────────────────────────────────────────
// DATABASE
// ─────────────────────────────────────────────────────

function openDb(): Database.Database {
  if (!fs.existsSync(DB_PATH)) {
    console.error(`Database not found at ${DB_PATH}`);
    process.exit(1);
  }
  const db = new Database(DB_PATH);
  db.pragma('journal_mode = WAL');
  sqliteVec.load(db);
  return db;
}

// ─────────────────────────────────────────────────────
// NOTIFICATION
// ─────────────────────────────────────────────────────

function sendNotification(title: string, message: string): void {
  // Use osascript for macOS notifications
  const safeTitle = title.replace(/"/g, '\\"');
  const safeMessage = message.replace(/"/g, '\\"');
  try {
    execSync(
      `osascript -e 'display notification "${safeMessage}" with title "${safeTitle}"'`,
      { timeout: 5000 }
    );
    console.log(`[notify] ${title}: ${message}`);
  } catch (err: any) {
    console.error(`[notify] Failed: ${err.message}`);
  }
}

// ─────────────────────────────────────────────────────
// LOG TO DB
// ─────────────────────────────────────────────────────

function logFire(db: Database.Database, type: string, content: string): void {
  db.prepare(
    `INSERT INTO accountability_log (id, type, content, fired_at, acknowledged) VALUES (?, ?, ?, ?, 0)`
  ).run(randomUUID(), type, content, Date.now());
}

function firedInLast24h(db: Database.Database, type: string, contentMatch: string): boolean {
  const twentyFourHoursAgo = Date.now() - (24 * 60 * 60 * 1000);
  const row = db.prepare(
    `SELECT COUNT(*) as cnt FROM accountability_log WHERE type = ? AND content LIKE ? AND fired_at > ?`
  ).get(type, `%${contentMatch}%`, twentyFourHoursAgo) as any;
  return (row?.cnt || 0) > 0;
}

// ─────────────────────────────────────────────────────
// GOOGLE CALENDAR HELPER
// ─────────────────────────────────────────────────────

async function getNextCalendarEvents(count: number): Promise<string[]> {
  try {
    if (!fs.existsSync(TOKENS_PATH)) return [];
    const tokens = JSON.parse(fs.readFileSync(TOKENS_PATH, 'utf8'));
    if (!tokens?.access_token) return [];

    const now = new Date().toISOString();
    const endpoint = `/calendar/v3/calendars/primary/events?timeMin=${encodeURIComponent(now)}&singleEvents=true&orderBy=startTime&maxResults=${count}`;

    return new Promise((resolve) => {
      const url = new URL('https://www.googleapis.com' + endpoint);
      const req = https.request({
        hostname: url.hostname,
        path: url.pathname + url.search,
        method: 'GET',
        headers: { Authorization: `Bearer ${tokens.access_token}` }
      }, res => {
        let data = '';
        res.on('data', c => data += c);
        res.on('end', () => {
          try {
            const parsed = JSON.parse(data);
            const events = (parsed.items || []).map((e: any) => {
              const time = e.start?.dateTime ? new Date(e.start.dateTime).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) : 'All day';
              return `${time} — ${e.summary || 'No title'}`;
            });
            resolve(events);
          } catch {
            resolve([]);
          }
        });
      });
      req.on('error', () => resolve([]));
      req.end();
    });
  } catch {
    return [];
  }
}

// ─────────────────────────────────────────────────────
// TRIGGER 1: PROMISE_REMINDER
// ─────────────────────────────────────────────────────

function checkPromiseReminders(db: Database.Database): number {
  const now = Date.now();
  const fortyEightHoursAgo = now - (48 * 60 * 60 * 1000);

  const promises = db.prepare(
    `SELECT id, content, created_at FROM brain_items WHERE type = 'PROMISE' AND status = 'active' AND created_at < ?`
  ).all(fortyEightHoursAgo) as any[];

  let fired = 0;
  for (const p of promises) {
    if (firedInLast24h(db, 'promise_reminder', p.id)) continue;

    const daysAgo = Math.floor((now - p.created_at) / (24 * 60 * 60 * 1000));
    const contentSnippet = p.content.substring(0, 50);
    const message = `You promised. ${daysAgo} days ago.`;

    sendNotification('Lighthaus', `${contentSnippet}. ${message}`);
    logFire(db, 'promise_reminder', `${p.id}|${message}`);
    fired++;
  }
  return fired;
}

// ─────────────────────────────────────────────────────
// TRIGGER 2: PROJECT_DRIFT
// ─────────────────────────────────────────────────────

function checkProjectDrift(db: Database.Database): number {
  const now = Date.now();

  const projects = db.prepare(
    `SELECT id, name, last_touched, importance FROM projects WHERE status = 'active'`
  ).all() as any[];

  let fired = 0;
  for (const proj of projects) {
    const importance = proj.importance || 3;
    // importance=5 → 2 days, importance=3 → 6 days, importance=1 → 10 days
    const driftThresholdDays = importance * 2;
    const driftThresholdMs = driftThresholdDays * 24 * 60 * 60 * 1000;

    if (!proj.last_touched || (now - proj.last_touched) <= driftThresholdMs) continue;
    if (firedInLast24h(db, 'project_nudge', proj.id)) continue;

    const daysStale = Math.floor((now - proj.last_touched) / (24 * 60 * 60 * 1000));
    const message = `${proj.name}. ${daysStale} days. You said it was important.`;

    sendNotification('Lighthaus', message);
    logFire(db, 'project_nudge', `${proj.id}|${message}`);
    fired++;
  }
  return fired;
}

// ─────────────────────────────────────────────────────
// TRIGGER 3: SPIRAL_DETECTOR
// ─────────────────────────────────────────────────────

function checkSpiralDetector(db: Database.Database): number {
  const now = Date.now();
  const twentyFourHoursAgo = now - (24 * 60 * 60 * 1000);

  const recentIdeas = db.prepare(
    `SELECT tags FROM brain_items WHERE type = 'IDEA' AND created_at > ?`
  ).all(twentyFourHoursAgo) as any[];

  const uniqueProjectTags = new Set(
    recentIdeas.map(i => i.tags).filter(Boolean)
  );

  const activeProjectCount = (db.prepare(
    `SELECT COUNT(*) as cnt FROM projects WHERE status = 'active'`
  ).get() as any)?.cnt || 0;

  if (uniqueProjectTags.size < 2 || activeProjectCount < 3) return 0;
  if (firedInLast24h(db, 'spiral_detector', 'spiral')) return 0;

  // Overlay card only — no macOS notification (too intrusive per spec)
  const message = `New idea detected. You have ${activeProjectCount} active projects. Log it or start it.`;
  console.log(`[spiral] ${message}`);
  logFire(db, 'spiral_detector', `spiral|${message}`);
  return 1;
}

// ─────────────────────────────────────────────────────
// TRIGGER 4: MORNING_BRIEF
// ─────────────────────────────────────────────────────

async function checkMorningBrief(db: Database.Database): Promise<number> {
  if (firedInLast24h(db, 'morning_brief', 'morning')) return 0;

  const now = Date.now();
  const twentyFourHoursAgo = now - (24 * 60 * 60 * 1000);

  const promiseCount = (db.prepare(
    `SELECT COUNT(*) as cnt FROM brain_items WHERE type = 'PROMISE' AND status = 'active'`
  ).get() as any)?.cnt || 0;

  const stalledProjects = db.prepare(
    `SELECT name FROM projects WHERE status = 'stalled'`
  ).all() as any[];

  const topIdea = db.prepare(
    `SELECT content FROM brain_items WHERE type = 'IDEA' AND created_at > ? ORDER BY confidence DESC LIMIT 1`
  ).get(twentyFourHoursAgo) as any;

  const calendarEvents = await getNextCalendarEvents(3);

  let brief = `${promiseCount} open promises.`;
  if (stalledProjects.length > 0) {
    brief += ` ${stalledProjects.length} stalled projects: ${stalledProjects.map(p => p.name).join(', ')}.`;
  }
  if (calendarEvents.length > 0) {
    brief += ` Next: ${calendarEvents[0]}.`;
  }
  if (topIdea) {
    brief += ` Yesterday's top idea: ${topIdea.content.substring(0, 40)}.`;
  }

  sendNotification('Lighthaus — Morning', brief);
  logFire(db, 'morning_brief', `morning|${brief}`);
  return 1;
}

// ─────────────────────────────────────────────────────
// TRIGGER 5: END_OF_DAY
// ─────────────────────────────────────────────────────

function checkEndOfDay(db: Database.Database): number {
  if (firedInLast24h(db, 'end_of_day', 'eod')) return 0;

  const now = Date.now();
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const startMs = startOfDay.getTime();

  const capturedToday = (db.prepare(
    `SELECT COUNT(*) as cnt FROM brain_items WHERE created_at > ?`
  ).get(startMs) as any)?.cnt || 0;

  const unresolvedCount = (db.prepare(
    `SELECT COUNT(*) as cnt FROM brain_items WHERE status = 'active' AND type IN ('TASK', 'PROMISE')`
  ).get() as any)?.cnt || 0;

  const message = `${capturedToday} items captured today. ${unresolvedCount} unresolved.`;

  sendNotification('Lighthaus — End of Day', message);
  logFire(db, 'end_of_day', `eod|${message}`);
  return 1;
}

// ─────────────────────────────────────────────────────
// TRIGGER 6: SURPRISE_NUDGE
// ─────────────────────────────────────────────────────

function checkSurpriseNudge(db: Database.Database): number {
  if (firedInLast24h(db, 'surprise_nudge', 'surprise')) return 0;

  const now = Date.now();

  // Pick one stalled project or overdue promise at random
  const candidates: { name: string; type: string }[] = [];

  const stalledProjects = db.prepare(
    `SELECT name FROM projects WHERE status = 'stalled'`
  ).all() as any[];
  for (const p of stalledProjects) {
    candidates.push({ name: p.name, type: 'project' });
  }

  const fortyEightHoursAgo = now - (48 * 60 * 60 * 1000);
  const overduePromises = db.prepare(
    `SELECT content FROM brain_items WHERE type = 'PROMISE' AND status = 'active' AND created_at < ?`
  ).all(fortyEightHoursAgo) as any[];
  for (const p of overduePromises) {
    candidates.push({ name: p.content.substring(0, 50), type: 'promise' });
  }

  if (candidates.length === 0) return 0;

  const pick = candidates[Math.floor(Math.random() * candidates.length)];
  const message = `${pick.name}. Still there.`;

  sendNotification('Lighthaus', message);
  logFire(db, 'surprise_nudge', `surprise|${message}`);
  return 1;
}

// ─────────────────────────────────────────────────────
// MAIN — RUN ALL CHECKS
// ─────────────────────────────────────────────────────

async function main(): Promise<void> {
  const mode = process.argv[2] || 'all';
  const db = openDb();

  console.log(`[accountability] Running checks: ${mode}`);

  let totalFired = 0;

  if (mode === 'all' || mode === 'promises') {
    totalFired += checkPromiseReminders(db);
  }
  if (mode === 'all' || mode === 'projects') {
    totalFired += checkProjectDrift(db);
  }
  if (mode === 'all' || mode === 'spiral') {
    totalFired += checkSpiralDetector(db);
  }
  if (mode === 'morning') {
    totalFired += await checkMorningBrief(db);
  }
  if (mode === 'eod') {
    totalFired += checkEndOfDay(db);
  }
  if (mode === 'nudge') {
    totalFired += checkSurpriseNudge(db);
  }
  if (mode === 'all') {
    // For 'all', also run the time-based ones if appropriate
    const hour = new Date().getHours();
    if (hour >= 6 && hour <= 8) {
      totalFired += await checkMorningBrief(db);
    }
    if (hour >= 17 && hour <= 19) {
      totalFired += checkEndOfDay(db);
    }
    if (hour >= 10 && hour <= 16) {
      totalFired += checkSurpriseNudge(db);
    }
  }

  console.log(`[accountability] Done. ${totalFired} notifications fired.`);
  db.close();
}

main().catch(err => {
  console.error('[accountability] Error:', err);
  process.exit(1);
});
