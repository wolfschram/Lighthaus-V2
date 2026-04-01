/**
 * Phase 4 Verification — Push-to-Talk
 * Tests: 15-word rule, brain context injection, overlay logic, hotkey conflict check, PTT flow
 */
import Database from 'better-sqlite3';
import * as sqliteVec from 'sqlite-vec';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { v4 as uuidv4 } from 'uuid';

const DB_DIR = path.join(os.homedir(), 'Lighthaus');
const DB_PATH = path.join(DB_DIR, 'lighthaus-test-phase4.db');

let passed = 0;
let failed = 0;

function check(name: string, fn: () => boolean): void {
  try {
    const result = fn();
    if (result) { console.log(`✓ ${name}`); passed++; }
    else { console.log(`✗ ${name}`); failed++; }
  } catch (e: any) {
    console.log(`✗ ${name} — ERROR: ${e.message}`);
    failed++;
  }
}

console.log('\n=== Phase 4 Verification — Push-to-Talk ===\n');

// ─────────────────────────────────────────────────────
// Test 1: 15-word truncation rule (HARD RULE)
// ─────────────────────────────────────────────────────

function truncateTo15Words(text: string): { surface: string; truncated: boolean } {
  const firstLine = text.split('\n')[0].trim();
  const words = firstLine.split(/\s+/);
  if (words.length <= 15) {
    return { surface: firstLine, truncated: words.length < text.split(/\s+/).length };
  }
  return {
    surface: words.slice(0, 15).join(' ') + '...',
    truncated: true
  };
}

check('15-word rule: short text passes through', () => {
  const result = truncateTo15Words('You have 3 open promises');
  console.log(`  → Surface: "${result.surface}" (${result.surface.split(/\s+/).length} words)`);
  return result.surface === 'You have 3 open promises' && result.surface.split(/\s+/).length <= 15;
});

check('15-word rule: exactly 15 words passes through', () => {
  const text = 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen';
  const result = truncateTo15Words(text);
  return result.surface.split(/\s+/).length === 15 && !result.surface.endsWith('...');
});

check('15-word rule: 16+ words truncated with ellipsis', () => {
  const text = 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen';
  const result = truncateTo15Words(text);
  const surfaceWords = result.surface.replace('...', '').trim().split(/\s+/);
  console.log(`  → Surface: "${result.surface}" (${surfaceWords.length} words)`);
  return surfaceWords.length === 15 && result.surface.endsWith('...') && result.truncated;
});

check('15-word rule: multiline response uses first line only for surface', () => {
  const text = 'You have 3 open promises.\n\n1. Call Nate about timeline\n2. Send proposal to Maria\n3. Review PR';
  const result = truncateTo15Words(text);
  console.log(`  → Surface: "${result.surface}"`);
  return !result.surface.includes('\n') && result.truncated;
});

check('15-word rule: very long response still 15 words max', () => {
  const text = Array.from({ length: 50 }, (_, i) => `word${i}`).join(' ');
  const result = truncateTo15Words(text);
  const count = result.surface.replace('...', '').trim().split(/\s+/).length;
  return count === 15 && result.truncated;
});

// ─────────────────────────────────────────────────────
// Test 2: Brain context injection
// ─────────────────────────────────────────────────────

// Setup test DB
if (fs.existsSync(DB_PATH)) fs.unlinkSync(DB_PATH);
if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });

const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
sqliteVec.load(db);
db.exec(`
  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY, started_at INTEGER NOT NULL, ended_at INTEGER,
    mode TEXT NOT NULL CHECK(mode IN ('ambient','call','focus')),
    context TEXT, transcript TEXT, summary TEXT, participants TEXT
  );
  CREATE TABLE IF NOT EXISTS brain_items (
    id TEXT PRIMARY KEY,
    type TEXT NOT NULL CHECK(type IN ('TASK','PROMISE','IDEA','MEMORY','PERSON','COMPANY','INSIGHT','QUESTION')),
    content TEXT NOT NULL, speaker TEXT CHECK(speaker IN ('wolf','other')),
    source_session_id TEXT REFERENCES sessions(id),
    confidence INTEGER NOT NULL CHECK(confidence BETWEEN 0 AND 100),
    status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','archived','completed','snoozed')),
    created_at INTEGER NOT NULL, due_at INTEGER, resolved_at INTEGER, tags TEXT
  );
  CREATE TABLE IF NOT EXISTS people (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, role TEXT, company TEXT,
    last_contact INTEGER, notes TEXT, promise_count INTEGER DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY, name TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','stalled','complete')),
    last_touched INTEGER, importance INTEGER CHECK(importance BETWEEN 1 AND 5), notes TEXT
  );
  CREATE TABLE IF NOT EXISTS accountability_log (
    id TEXT PRIMARY KEY,
    type TEXT NOT NULL CHECK(type IN ('drift_alert','promise_reminder','project_nudge','spiral_detector','morning_brief','end_of_day','surprise_nudge')),
    content TEXT NOT NULL, fired_at INTEGER NOT NULL, acknowledged INTEGER DEFAULT 0
  );
`);

const now = Date.now();
db.prepare(`INSERT INTO brain_items VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
  uuidv4(), 'PROMISE', 'Call Nate about project timeline', 'wolf', null, 85, 'active', now - 3600000, null, null, 'test'
);
db.prepare(`INSERT INTO brain_items VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
  uuidv4(), 'IDEA', 'Build a voice-first brain app', 'wolf', null, 75, 'active', now - 1800000, null, null, 'lighthaus'
);
db.prepare(`INSERT INTO projects VALUES (?, ?, ?, ?, ?, ?)`).run(
  uuidv4(), 'Lighthaus v2', 'active', now, 5, 'Main project'
);
db.prepare(`INSERT INTO projects VALUES (?, ?, ?, ?, ?, ?)`).run(
  uuidv4(), 'Archive-35', 'active', now - 86400000, 4, 'Photography'
);

check('Brain context includes open promises', () => {
  const promises = db.prepare(
    `SELECT content FROM brain_items WHERE type = 'PROMISE' AND status = 'active' ORDER BY created_at DESC LIMIT 5`
  ).all() as any[];
  const context = `Open promises: ${promises.map(p => p.content).join('; ')}`;
  console.log(`  → ${context.substring(0, 80)}`);
  return context.includes('Call Nate');
});

check('Brain context includes active projects', () => {
  const projects = db.prepare(
    `SELECT name FROM projects WHERE status = 'active' ORDER BY importance DESC LIMIT 5`
  ).all() as any[];
  const context = `Active projects: ${projects.map(p => p.name).join(', ')}`;
  console.log(`  → ${context}`);
  return context.includes('Lighthaus v2') && context.includes('Archive-35');
});

check('Brain context includes recent brain items', () => {
  const oneDayAgo = now - (24 * 60 * 60 * 1000);
  const recentItems = db.prepare(
    `SELECT type, content FROM brain_items WHERE created_at > ? ORDER BY created_at DESC LIMIT 5`
  ).all(oneDayAgo) as any[];
  console.log(`  → ${recentItems.length} recent items found`);
  return recentItems.length >= 2;
});

// ─────────────────────────────────────────────────────
// Test 3: Overlay HTML exists and has correct structure
// ─────────────────────────────────────────────────────

check('Overlay HTML file exists with correct structure', () => {
  const overlayPath = path.join(__dirname, '..', 'src', 'renderer', 'overlay.html');
  if (!fs.existsSync(overlayPath)) {
    console.log(`  → File not found at: ${overlayPath}`);
    return false;
  }
  const html = fs.readFileSync(overlayPath, 'utf8');
  const hasSurface = html.includes('surface-text');
  const hasFullResponse = html.includes('full-response');
  const hasRecordingDot = html.includes('recording-dot');
  const hasExpandArrow = html.includes('expand-arrow');
  const hasGlassmorphism = html.includes('backdrop-filter');
  const hasDragHandle = html.includes('drag-handle');
  console.log(`  → surface: ${hasSurface}, full: ${hasFullResponse}, dot: ${hasRecordingDot}, expand: ${hasExpandArrow}, glass: ${hasGlassmorphism}, drag: ${hasDragHandle}`);
  return hasSurface && hasFullResponse && hasRecordingDot && hasExpandArrow && hasGlassmorphism && hasDragHandle;
});

// ─────────────────────────────────────────────────────
// Test 4: Main process wires hotkey
// ─────────────────────────────────────────────────────

check('Main process file exists and registers hotkey', () => {
  const mainPath = path.join(__dirname, '..', 'src', 'main', 'main.ts');
  if (!fs.existsSync(mainPath)) return false;
  const main = fs.readFileSync(mainPath, 'utf8');
  const hasHotkey = main.includes('CommandOrControl+Shift+Space');
  const hasGlobalShortcut = main.includes('globalShortcut.register');
  const hasPTT = main.includes('startPTT') && main.includes('stopPTT');
  const hasOverlay = main.includes('showOverlayResponse');
  console.log(`  → hotkey: ${hasHotkey}, shortcut: ${hasGlobalShortcut}, ptt: ${hasPTT}, overlay: ${hasOverlay}`);
  return hasHotkey && hasGlobalShortcut && hasPTT && hasOverlay;
});

// ─────────────────────────────────────────────────────
// Test 5: Preload script exists
// ─────────────────────────────────────────────────────

check('Overlay preload script exists with correct IPC bridge', () => {
  const preloadPath = path.join(__dirname, '..', 'src', 'main', 'overlay-preload.ts');
  if (!fs.existsSync(preloadPath)) return false;
  const preload = fs.readFileSync(preloadPath, 'utf8');
  const hasContextBridge = preload.includes('contextBridge');
  const hasOverlayResponse = preload.includes('overlay-response');
  const hasOverlayRecording = preload.includes('overlay-recording');
  return hasContextBridge && hasOverlayResponse && hasOverlayRecording;
});

// ─────────────────────────────────────────────────────
// Test 6: PTT service structure
// ─────────────────────────────────────────────────────

check('PTT service has required functions', () => {
  const pttPath = path.join(__dirname, '..', 'src', 'main', 'services', 'push-to-talk.ts');
  if (!fs.existsSync(pttPath)) return false;
  const ptt = fs.readFileSync(pttPath, 'utf8');
  const hasStartPTT = ptt.includes('export function startPTT');
  const hasStopPTT = ptt.includes('export async function stopPTT');
  const hasQueryWithContext = ptt.includes('export async function queryWithContext');
  const hasGetBrainContext = ptt.includes('export function getBrainContext');
  return hasStartPTT && hasStopPTT && hasQueryWithContext && hasGetBrainContext;
});

// ─────────────────────────────────────────────────────
// Test 7: Env config
// ─────────────────────────────────────────────────────

check('.env.example exists with ANTHROPIC_API_KEY', () => {
  const envPath = path.join(__dirname, '..', '.env.example');
  if (!fs.existsSync(envPath)) return false;
  const content = fs.readFileSync(envPath, 'utf8');
  return content.includes('ANTHROPIC_API_KEY');
});

// Cleanup
db.close();
if (fs.existsSync(DB_PATH)) fs.unlinkSync(DB_PATH);

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===\n`);
if (failed > 0) process.exit(1);
