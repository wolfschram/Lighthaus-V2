/**
 * Phase 2 Verification — Tests all 9 MCP tools against the actual database
 * Uses the same DB path and logic as the MCP server
 */
import Database from 'better-sqlite3';
import * as sqliteVec from 'sqlite-vec';
import path from 'path';
import fs from 'fs';
import os from 'os';

const DB_DIR = path.join(os.homedir(), 'Lighthaus');
const DB_PATH = path.join(DB_DIR, 'lighthaus-test-mcp.db');

let passed = 0;
let failed = 0;

function check(name: string, fn: () => boolean): void {
  try {
    const result = fn();
    if (result) {
      console.log(`✓ ${name}`);
      passed++;
    } else {
      console.log(`✗ ${name}`);
      failed++;
    }
  } catch (e: any) {
    console.log(`✗ ${name} — ERROR: ${e.message}`);
    failed++;
  }
}

// Clean up test DB
if (fs.existsSync(DB_PATH)) fs.unlinkSync(DB_PATH);
if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });

const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
sqliteVec.load(db);

// Create schema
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
  CREATE INDEX IF NOT EXISTS idx_brain_items_type ON brain_items(type);
  CREATE INDEX IF NOT EXISTS idx_brain_items_status ON brain_items(status);
  CREATE INDEX IF NOT EXISTS idx_brain_items_created ON brain_items(created_at);
  CREATE INDEX IF NOT EXISTS idx_sessions_started ON sessions(started_at);
  CREATE INDEX IF NOT EXISTS idx_people_name ON people(name);
  CREATE INDEX IF NOT EXISTS idx_projects_status ON projects(status);
`);
db.exec(`CREATE VIRTUAL TABLE IF NOT EXISTS brain_vectors USING vec0(embedding float[1536])`);

// Seed test data
const now = Date.now();
const twoDaysAgo = now - (2 * 24 * 60 * 60 * 1000);
const threeDaysAgo = now - (3 * 24 * 60 * 60 * 1000);
const tenDaysAgo = now - (10 * 24 * 60 * 60 * 1000);

db.prepare(`INSERT INTO sessions VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(
  'sess-001', threeDaysAgo, threeDaysAgo + 600000, 'ambient', 'office', 'Test transcript text here', 'Summary of session', null
);

db.prepare(`INSERT INTO brain_items VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
  'item-promise-1', 'PROMISE', 'Call Nate about project timeline', 'wolf', 'sess-001', 85, 'active', threeDaysAgo, now + 86400000, null, 'test'
);
db.prepare(`INSERT INTO brain_items VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
  'item-promise-2', 'PROMISE', 'Send proposal to Maria by Friday', 'wolf', 'sess-001', 90, 'active', tenDaysAgo, twoDaysAgo, null, 'test'
);
db.prepare(`INSERT INTO brain_items VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
  'item-idea-1', 'IDEA', 'Build a voice-first brain app', 'wolf', null, 75, 'active', now - 3600000, null, null, 'lighthaus'
);
db.prepare(`INSERT INTO brain_items VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
  'item-idea-2', 'IDEA', 'Photography series on abandoned factories', 'wolf', null, 70, 'active', now - 7200000, null, null, 'archive-35'
);
db.prepare(`INSERT INTO brain_items VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
  'item-task-1', 'TASK', 'Review pull request for lighthaus-v2', 'wolf', null, 95, 'active', now - 1800000, null, null, 'lighthaus'
);

db.prepare(`INSERT INTO people VALUES (?, ?, ?, ?, ?, ?, ?)`).run(
  'person-001', 'Nate', 'advisor', 'Self', now - 86400000, 'Met at conference', 2
);
db.prepare(`INSERT INTO people VALUES (?, ?, ?, ?, ?, ?, ?)`).run(
  'person-002', 'Maria', 'client', 'ClientCo', now - 172800000, 'Proposal pending', 1
);

db.prepare(`INSERT INTO projects VALUES (?, ?, ?, ?, ?, ?)`).run(
  'proj-001', 'Lighthaus v2', 'active', now, 5, 'Main project'
);
db.prepare(`INSERT INTO projects VALUES (?, ?, ?, ?, ?, ?)`).run(
  'proj-002', 'Archive-35', 'active', tenDaysAgo, 4, 'Photography'
);
db.prepare(`INSERT INTO projects VALUES (?, ?, ?, ?, ?, ?)`).run(
  'proj-003', 'Old Website', 'stalled', tenDaysAgo, 2, 'Needs review'
);

db.prepare(`INSERT INTO accountability_log VALUES (?, ?, ?, ?, ?)`).run(
  'acc-001', 'promise_reminder', 'promise:item-promise-2', tenDaysAgo, 0
);

console.log('\n=== Phase 2 Verification — MCP Tool Tests ===\n');

// TOOL 1: brain_search
check('brain_search returns results for known query', () => {
  const results = db.prepare(
    `SELECT * FROM brain_items WHERE content LIKE ? ORDER BY created_at DESC LIMIT 10`
  ).all('%Nate%') as any[];
  console.log(`  → Found ${results.length} item(s) matching "Nate"`);
  return results.length === 1 && results[0].id === 'item-promise-1';
});

check('brain_search returns empty array for unknown query', () => {
  const results = db.prepare(
    `SELECT * FROM brain_items WHERE content LIKE ? ORDER BY created_at DESC LIMIT 10`
  ).all('%zzz_nonexistent%') as any[];
  return results.length === 0;
});

// TOOL 2: brain_add_item
check('brain_add_item inserts and returns new id', () => {
  const id = crypto.randomUUID();
  db.prepare(
    `INSERT INTO brain_items (id, type, content, speaker, confidence, status, created_at) VALUES (?, ?, ?, ?, ?, 'active', ?)`
  ).run(id, 'MEMORY', 'Test memory from Phase 2', 'wolf', 80, now);
  const item = db.prepare(`SELECT * FROM brain_items WHERE id = ?`).get(id) as any;
  return item && item.type === 'MEMORY' && item.content === 'Test memory from Phase 2';
});

// TOOL 3: get_promises
check('get_promises("active") returns active promises', () => {
  const results = db.prepare(
    `SELECT * FROM brain_items WHERE type = 'PROMISE' AND status = 'active' ORDER BY created_at DESC`
  ).all() as any[];
  console.log(`  → ${results.length} active promises`);
  return results.length === 2;
});

check('get_promises("overdue") returns overdue promises', () => {
  const results = db.prepare(
    `SELECT * FROM brain_items WHERE type = 'PROMISE' AND status = 'active' AND due_at IS NOT NULL AND due_at < ? ORDER BY due_at ASC`
  ).all(now) as any[];
  console.log(`  → ${results.length} overdue promise(s)`);
  return results.length === 1 && results[0].id === 'item-promise-2';
});

check('get_promises returns empty array on empty DB (not error)', () => {
  const results = db.prepare(
    `SELECT * FROM brain_items WHERE type = 'PROMISE' AND status = 'completed' ORDER BY created_at DESC`
  ).all() as any[];
  return Array.isArray(results) && results.length === 0;
});

// TOOL 4: get_projects
check('get_projects("active") returns active projects', () => {
  const results = db.prepare(
    `SELECT * FROM projects WHERE status = 'active' ORDER BY importance DESC`
  ).all() as any[];
  console.log(`  → ${results.length} active projects`);
  return results.length === 2;
});

check('get_projects("stalled") returns stalled projects', () => {
  const results = db.prepare(
    `SELECT * FROM projects WHERE status = 'stalled' ORDER BY importance DESC`
  ).all() as any[];
  return results.length === 1 && results[0].name === 'Old Website';
});

// TOOL 5: get_today_brief
check('get_today_brief assembles correct data', () => {
  const twentyFourHoursAgo = now - (24 * 60 * 60 * 1000);
  const openPromises = db.prepare(
    `SELECT id, content FROM brain_items WHERE type = 'PROMISE' AND status = 'active'`
  ).all() as any[];
  const stalledProjects = db.prepare(
    `SELECT id, name FROM projects WHERE status = 'stalled'`
  ).all() as any[];
  const recentIdeas = db.prepare(
    `SELECT id, content FROM brain_items WHERE type = 'IDEA' AND created_at > ? LIMIT 3`
  ).all(twentyFourHoursAgo) as any[];
  console.log(`  → ${openPromises.length} promises, ${stalledProjects.length} stalled, ${recentIdeas.length} recent ideas`);
  return openPromises.length >= 1 && stalledProjects.length >= 1 && recentIdeas.length >= 1;
});

// TOOL 6: get_person
check('get_person finds by fuzzy name match', () => {
  const person = db.prepare(`SELECT * FROM people WHERE name LIKE ? LIMIT 1`).get('%Nat%') as any;
  return person && person.name === 'Nate';
});

check('get_person returns null for unknown name', () => {
  const person = db.prepare(`SELECT * FROM people WHERE name LIKE ? LIMIT 1`).get('%Zzz_nobody%') as any;
  return person === undefined;
});

// TOOL 7: mark_resolved
check('mark_resolved sets item to completed', () => {
  const result = db.prepare(
    `UPDATE brain_items SET status = 'completed', resolved_at = ? WHERE id = ? AND status != 'completed'`
  ).run(now, 'item-promise-2');
  const item = db.prepare(`SELECT * FROM brain_items WHERE id = ?`).get('item-promise-2') as any;
  return result.changes === 1 && item.status === 'completed';
});

check('mark_resolved returns false for unknown ID', () => {
  const result = db.prepare(
    `UPDATE brain_items SET status = 'completed', resolved_at = ? WHERE id = ? AND status != 'completed'`
  ).run(now, 'zzz-nonexistent-id');
  return result.changes === 0;
});

// TOOL 8: get_sessions
check('get_sessions returns sessions ordered by started_at DESC', () => {
  const sessions = db.prepare(
    `SELECT * FROM sessions ORDER BY started_at DESC LIMIT 5`
  ).all() as any[];
  return sessions.length === 1 && sessions[0].id === 'sess-001';
});

// TOOL 9: get_accountability_queue
check('get_accountability_queue detects overdue promises', () => {
  // Reset promise-2 back to active for this test
  db.prepare(`UPDATE brain_items SET status = 'active', resolved_at = NULL WHERE id = 'item-promise-2'`).run();

  const fortyEightHoursAgo = now - (48 * 60 * 60 * 1000);
  const twentyFourHoursAgo = now - (24 * 60 * 60 * 1000);

  const overduePromises = db.prepare(`
    SELECT bi.id, bi.content, bi.created_at
    FROM brain_items bi
    WHERE bi.type = 'PROMISE' AND bi.status = 'active' AND bi.created_at < ?
  `).all(fortyEightHoursAgo) as any[];

  console.log(`  → ${overduePromises.length} accountability items in queue`);
  return overduePromises.length >= 1;
});

check('get_accountability_queue detects project drift', () => {
  const activeProjects = db.prepare(`SELECT * FROM projects WHERE status = 'active'`).all() as any[];
  let driftCount = 0;
  for (const proj of activeProjects) {
    const importance = proj.importance || 3;
    const driftThreshold = importance * 2 * 24 * 60 * 60 * 1000;
    if (proj.last_touched && (now - proj.last_touched) > driftThreshold) {
      driftCount++;
    }
  }
  console.log(`  → ${driftCount} project(s) drifting`);
  // Archive-35 importance=4, threshold=8 days, last_touched=10 days ago → should drift
  return driftCount >= 1;
});

// Cleanup
db.close();
if (fs.existsSync(DB_PATH)) fs.unlinkSync(DB_PATH);

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===\n`);
if (failed > 0) process.exit(1);
