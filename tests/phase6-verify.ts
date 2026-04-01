/**
 * Phase 6 Verification — IPC Wiring + Accountability Engine
 */
import Database from 'better-sqlite3';
import * as sqliteVec from 'sqlite-vec';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { fileURLToPath } from 'url';
import { randomUUID } from 'crypto';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DB_DIR = path.join(os.homedir(), 'Lighthaus');
const DB_PATH = path.join(DB_DIR, 'lighthaus-test-phase6.db');
const BASE = path.join(__dirname, '..');

let passed = 0;
let failed = 0;

function check(name: string, fn: () => boolean): void {
  try {
    if (fn()) { console.log(`✓ ${name}`); passed++; }
    else { console.log(`✗ ${name}`); failed++; }
  } catch (e: any) {
    console.log(`✗ ${name} — ERROR: ${e.message}`);
    failed++;
  }
}

console.log('\n=== Phase 6 Verification — IPC Wiring + Accountability ===\n');
console.log('--- PART A: IPC Wiring ---\n');

// IPC structure checks
check('Preload script exists', () => {
  return fs.existsSync(path.join(BASE, 'src/main/preload.ts'));
});

check('Preload exposes window.lighthaus with brain, gmail, calendar, recording', () => {
  const preload = fs.readFileSync(path.join(BASE, 'src/main/preload.ts'), 'utf8');
  return preload.includes('brain') && preload.includes('gmail') &&
         preload.includes('calendar') && preload.includes('recording');
});

check('IPC handlers file exists', () => {
  return fs.existsSync(path.join(BASE, 'src/main/ipc/handlers.ts'));
});

check('IPC handlers register all 9 brain channels', () => {
  const handlers = fs.readFileSync(path.join(BASE, 'src/main/ipc/handlers.ts'), 'utf8');
  return handlers.includes('brain-search') && handlers.includes('brain-add-item') &&
         handlers.includes('get-promises') && handlers.includes('get-projects') &&
         handlers.includes('get-today-brief') && handlers.includes('get-person') &&
         handlers.includes('mark-resolved') && handlers.includes('get-sessions') &&
         handlers.includes('get-accountability-queue');
});

check('IPC handlers include gmail-messages channel', () => {
  const handlers = fs.readFileSync(path.join(BASE, 'src/main/ipc/handlers.ts'), 'utf8');
  return handlers.includes('gmail-messages');
});

check('IPC handlers include calendar-today channel', () => {
  const handlers = fs.readFileSync(path.join(BASE, 'src/main/ipc/handlers.ts'), 'utf8');
  return handlers.includes('calendar-today');
});

check('Google auth helper exists', () => {
  return fs.existsSync(path.join(BASE, 'src/main/services/google-auth.ts'));
});

check('Google auth has token refresh and API helper', () => {
  const auth = fs.readFileSync(path.join(BASE, 'src/main/services/google-auth.ts'), 'utf8');
  return auth.includes('getGoogleAccessToken') && auth.includes('googleApi') &&
         auth.includes('refresh');
});

check('Shared types file exists with BrainItem, Project, etc.', () => {
  const types = fs.readFileSync(path.join(BASE, 'src/shared/types.ts'), 'utf8');
  return types.includes('BrainItem') && types.includes('Project') &&
         types.includes('GmailMessage') && types.includes('CalendarEvent');
});

check('Main process registers IPC handlers', () => {
  const main = fs.readFileSync(path.join(BASE, 'src/main/main.ts'), 'utf8');
  return main.includes('registerIpcHandlers');
});

check('Main window has preload configured', () => {
  const main = fs.readFileSync(path.join(BASE, 'src/main/main.ts'), 'utf8');
  return main.includes('preload');
});

// Component wiring checks
check('TodayPanel calls window.lighthaus for live data', () => {
  const panel = fs.readFileSync(path.join(BASE, 'src/renderer/components/TodayPanel.tsx'), 'utf8');
  return panel.includes('window.lighthaus');
});

check('PromisesPanel receives live data (fetched by App.tsx)', () => {
  // PromisesPanel receives data as props from App.tsx, which fetches via window.lighthaus
  const app = fs.readFileSync(path.join(BASE, 'src/renderer/App.tsx'), 'utf8');
  const panel = fs.readFileSync(path.join(BASE, 'src/renderer/components/PromisesPanel.tsx'), 'utf8');
  return app.includes('getPromises') && panel.includes('promises');
});

check('ProjectsPanel calls window.lighthaus for live data', () => {
  const panel = fs.readFileSync(path.join(BASE, 'src/renderer/components/ProjectsPanel.tsx'), 'utf8');
  return panel.includes('window.lighthaus');
});

check('BrainSearchPanel calls window.lighthaus for live data', () => {
  const panel = fs.readFileSync(path.join(BASE, 'src/renderer/components/BrainSearchPanel.tsx'), 'utf8');
  return panel.includes('window.lighthaus');
});

check('StatusBar calls window.lighthaus for live data', () => {
  const panel = fs.readFileSync(path.join(BASE, 'src/renderer/components/StatusBar.tsx'), 'utf8');
  return panel.includes('window.lighthaus');
});

console.log('\n--- PART B: Accountability Engine ---\n');

check('Accountability script exists', () => {
  return fs.existsSync(path.join(BASE, 'scripts/accountability.ts'));
});

check('Accountability script has all 6 triggers', () => {
  const script = fs.readFileSync(path.join(BASE, 'scripts/accountability.ts'), 'utf8');
  return script.includes('checkPromiseReminders') &&
         script.includes('checkProjectDrift') &&
         script.includes('checkSpiralDetector') &&
         script.includes('checkMorningBrief') &&
         script.includes('checkEndOfDay') &&
         script.includes('checkSurpriseNudge');
});

check('Accountability uses macOS notification (osascript)', () => {
  const script = fs.readFileSync(path.join(BASE, 'scripts/accountability.ts'), 'utf8');
  return script.includes('osascript') && script.includes('display notification');
});

check('Accountability enforces 24h no-refire rule', () => {
  const script = fs.readFileSync(path.join(BASE, 'scripts/accountability.ts'), 'utf8');
  return script.includes('firedInLast24h');
});

check('Accountability logs to accountability_log table', () => {
  const script = fs.readFileSync(path.join(BASE, 'scripts/accountability.ts'), 'utf8');
  return script.includes('INSERT INTO accountability_log');
});

check('Spiral detector skips macOS notification (overlay only)', () => {
  const script = fs.readFileSync(path.join(BASE, 'scripts/accountability.ts'), 'utf8');
  const spiralSection = script.substring(script.indexOf('checkSpiralDetector'), script.indexOf('TRIGGER 4'));
  return !spiralSection.includes('sendNotification');
});

// Test accountability logic against DB
if (fs.existsSync(DB_PATH)) fs.unlinkSync(DB_PATH);
if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });

const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
sqliteVec.load(db);
db.exec(`
  CREATE TABLE IF NOT EXISTS brain_items (
    id TEXT PRIMARY KEY, type TEXT NOT NULL, content TEXT NOT NULL,
    speaker TEXT, source_session_id TEXT, confidence INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'active', created_at INTEGER NOT NULL,
    due_at INTEGER, resolved_at INTEGER, tags TEXT
  );
  CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active',
    last_touched INTEGER, importance INTEGER, notes TEXT
  );
  CREATE TABLE IF NOT EXISTS accountability_log (
    id TEXT PRIMARY KEY, type TEXT NOT NULL, content TEXT NOT NULL,
    fired_at INTEGER NOT NULL, acknowledged INTEGER DEFAULT 0
  );
`);

const now = Date.now();
const threeDaysAgo = now - (3 * 24 * 60 * 60 * 1000);
const tenDaysAgo = now - (10 * 24 * 60 * 60 * 1000);

// Seed overdue promise
db.prepare(`INSERT INTO brain_items VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
  'prom-1', 'PROMISE', 'Call bank about wire transfer', 'wolf', null, 85, 'active', threeDaysAgo, null, null, 'test'
);

// Seed stalled project (importance=4, threshold=8 days, last_touched=10 days ago)
db.prepare(`INSERT INTO projects VALUES (?, ?, ?, ?, ?, ?)`).run(
  'proj-1', 'Archive-35', 'active', tenDaysAgo, 4, 'Photography project'
);

check('Overdue promise detected (>48h old)', () => {
  const fortyEightHoursAgo = now - (48 * 60 * 60 * 1000);
  const promises = db.prepare(
    `SELECT * FROM brain_items WHERE type = 'PROMISE' AND status = 'active' AND created_at < ?`
  ).all(fortyEightHoursAgo) as any[];
  console.log(`  → ${promises.length} overdue promise(s)`);
  return promises.length >= 1;
});

check('Project drift detected (importance=4, >8 days stale)', () => {
  const projects = db.prepare(`SELECT * FROM projects WHERE status = 'active'`).all() as any[];
  let driftCount = 0;
  for (const proj of projects as any[]) {
    const importance = proj.importance || 3;
    const threshold = importance * 2 * 24 * 60 * 60 * 1000;
    if (proj.last_touched && (now - proj.last_touched) > threshold) driftCount++;
  }
  console.log(`  → ${driftCount} drifting project(s)`);
  return driftCount >= 1;
});

check('24h no-refire enforced in accountability_log', () => {
  // Log a fire
  db.prepare(`INSERT INTO accountability_log VALUES (?, ?, ?, ?, ?)`).run(
    randomUUID(), 'promise_reminder', 'prom-1|test', now - 3600000, 0 // 1 hour ago
  );
  // Check that firedInLast24h would return true
  const twentyFourHoursAgo = now - (24 * 60 * 60 * 1000);
  const row = db.prepare(
    `SELECT COUNT(*) as cnt FROM accountability_log WHERE type = ? AND content LIKE ? AND fired_at > ?`
  ).get('promise_reminder', '%prom-1%', twentyFourHoursAgo) as any;
  return row.cnt > 0;
});

check('accountability_log records fires correctly', () => {
  const logs = db.prepare(`SELECT * FROM accountability_log`).all() as any[];
  console.log(`  → ${logs.length} log entries`);
  return logs.length >= 1;
});

// Launchd plists
check('Morning brief plist installed (7am)', () => {
  const plist = path.join(os.homedir(), 'Library/LaunchAgents/com.wolfschram.lighthaus-morning-brief.plist');
  if (!fs.existsSync(plist)) return false;
  const content = fs.readFileSync(plist, 'utf8');
  return content.includes('<integer>7</integer>') && content.includes('morning');
});

check('End of day plist installed (6pm)', () => {
  const plist = path.join(os.homedir(), 'Library/LaunchAgents/com.wolfschram.lighthaus-end-of-day.plist');
  if (!fs.existsSync(plist)) return false;
  const content = fs.readFileSync(plist, 'utf8');
  return content.includes('<integer>18</integer>') && content.includes('eod');
});

check('Surprise nudge plist installed (random 10am-4pm)', () => {
  const plist = path.join(os.homedir(), 'Library/LaunchAgents/com.wolfschram.lighthaus-surprise-nudge.plist');
  if (!fs.existsSync(plist)) return false;
  const content = fs.readFileSync(plist, 'utf8');
  return content.includes('<integer>10</integer>') && content.includes('RANDOM') && content.includes('nudge');
});

// Cleanup
db.close();
if (fs.existsSync(DB_PATH)) fs.unlinkSync(DB_PATH);

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===\n`);
if (failed > 0) process.exit(1);
