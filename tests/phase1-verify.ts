/**
 * Phase 1 Verification Script
 * Tests all success criteria for Phase 1 — Foundation
 */
import Database from 'better-sqlite3';
import * as sqliteVec from 'sqlite-vec';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { v4 as uuidv4 } from 'uuid';

const DB_DIR = path.join(os.homedir(), 'Lighthaus');
const DB_PATH = path.join(DB_DIR, 'lighthaus-test.db');
const SWIFT_BINARY = path.join(__dirname, '..', 'bin', 'lighthaus-capture');
const V1_SWIFT_BINARY = path.join(os.homedir(), 'Documents', 'ACTIVE', 'lighthaus', 'lighthaus-v1', 'bin', 'lighthaus-capture');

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

// Clean up test DB if it exists
if (fs.existsSync(DB_PATH)) {
  fs.unlinkSync(DB_PATH);
}

// Ensure directory exists
if (!fs.existsSync(DB_DIR)) {
  fs.mkdirSync(DB_DIR, { recursive: true });
}

console.log('\n=== Phase 1 Verification ===\n');

// Test 1: SQLite opens without error
let db: Database.Database;
check('SQLite opens without error', () => {
  db = new Database(DB_PATH);
  db.pragma('journal_mode = WAL');
  return true;
});

// Test 2: sqlite-vec extension loads
check('sqlite-vec extension loads (vec_version() returns value)', () => {
  sqliteVec.load(db!);
  const row = db!.prepare('SELECT vec_version() as version').get() as any;
  console.log(`  → vec_version() = ${row.version}`);
  return typeof row.version === 'string' && row.version.length > 0;
});

// Test 3: All 5 tables created
check('All 5 tables created', () => {
  // Run schema
  db!.exec(`
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      started_at INTEGER NOT NULL,
      ended_at INTEGER,
      mode TEXT NOT NULL CHECK(mode IN ('ambient','call','focus')),
      context TEXT,
      transcript TEXT,
      summary TEXT,
      participants TEXT
    );
    CREATE TABLE IF NOT EXISTS brain_items (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL CHECK(type IN ('TASK','PROMISE','IDEA','MEMORY','PERSON','COMPANY','INSIGHT','QUESTION')),
      content TEXT NOT NULL,
      speaker TEXT CHECK(speaker IN ('wolf','other')),
      source_session_id TEXT REFERENCES sessions(id),
      confidence INTEGER NOT NULL CHECK(confidence BETWEEN 0 AND 100),
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','archived','completed','snoozed')),
      created_at INTEGER NOT NULL,
      due_at INTEGER,
      resolved_at INTEGER,
      tags TEXT
    );
    CREATE TABLE IF NOT EXISTS people (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      role TEXT,
      company TEXT,
      last_contact INTEGER,
      notes TEXT,
      promise_count INTEGER DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','stalled','complete')),
      last_touched INTEGER,
      importance INTEGER CHECK(importance BETWEEN 1 AND 5),
      notes TEXT
    );
    CREATE TABLE IF NOT EXISTS accountability_log (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL CHECK(type IN ('drift_alert','promise_reminder','project_nudge','spiral_detector','morning_brief','end_of_day','surprise_nudge')),
      content TEXT NOT NULL,
      fired_at INTEGER NOT NULL,
      acknowledged INTEGER DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_brain_items_type ON brain_items(type);
    CREATE INDEX IF NOT EXISTS idx_brain_items_status ON brain_items(status);
    CREATE INDEX IF NOT EXISTS idx_brain_items_created ON brain_items(created_at);
    CREATE INDEX IF NOT EXISTS idx_sessions_started ON sessions(started_at);
    CREATE INDEX IF NOT EXISTS idx_people_name ON people(name);
    CREATE INDEX IF NOT EXISTS idx_projects_status ON projects(status);
  `);

  // Also create the vector table
  db!.exec(`CREATE VIRTUAL TABLE IF NOT EXISTS brain_vectors USING vec0(embedding float[1536])`);

  const tables = db!.prepare(
    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE 'vec_%' ORDER BY name"
  ).all() as { name: string }[];
  const tableNames = tables.map(t => t.name);
  console.log(`  → Tables found: ${tableNames.join(', ')}`);
  const required = ['accountability_log', 'brain_items', 'people', 'projects', 'sessions'];
  return required.every(t => tableNames.includes(t));
});

// Test 4: Swift binary accessible
check('Swift binary accessible', () => {
  // Check both possible locations
  const exists = fs.existsSync(SWIFT_BINARY) || fs.existsSync(V1_SWIFT_BINARY);
  if (fs.existsSync(SWIFT_BINARY)) {
    console.log(`  → Found at: ${SWIFT_BINARY}`);
  } else if (fs.existsSync(V1_SWIFT_BINARY)) {
    console.log(`  → Found at v1 location: ${V1_SWIFT_BINARY}`);
  }
  return exists;
});

// Test 5: brain_item insert + retrieve works
check('brain_item insert + retrieve works', () => {
  const id = uuidv4();
  const now = Date.now();

  db!.prepare(`
    INSERT INTO brain_items (id, type, content, speaker, confidence, status, created_at, tags)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, 'IDEA', 'Test brain item for Phase 1 verification', 'wolf', 85, 'active', now, 'test');

  const item = db!.prepare('SELECT * FROM brain_items WHERE id = ?').get(id) as any;
  console.log(`  → Inserted and retrieved: id=${item.id}, type=${item.type}, content="${item.content}"`);
  return item.id === id && item.type === 'IDEA' && item.content === 'Test brain item for Phase 1 verification';
});

// Cleanup
db!.close();
if (fs.existsSync(DB_PATH)) {
  fs.unlinkSync(DB_PATH);
}

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===\n`);

if (failed > 0) {
  process.exit(1);
}
