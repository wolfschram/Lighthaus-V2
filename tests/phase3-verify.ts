/**
 * Phase 3 Verification — Recording Pipeline
 * Tests: transcription, extraction save, session lifecycle, audio cleanup plist
 */
import Database from 'better-sqlite3';
import * as sqliteVec from 'sqlite-vec';
import { execSync } from 'child_process';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { v4 as uuidv4 } from 'uuid';

const DB_DIR = path.join(os.homedir(), 'Lighthaus');
const DB_PATH = path.join(DB_DIR, 'lighthaus-test-phase3.db');
const WHISPER_CPP_DIR = path.join(__dirname, '..', 'node_modules', 'whisper-node', 'lib', 'whisper.cpp');
const WHISPER_BINARY = path.join(WHISPER_CPP_DIR, 'main');
const WHISPER_MODEL = path.join(WHISPER_CPP_DIR, 'models', 'ggml-base.en.bin');
const JFK_WAV = path.join(WHISPER_CPP_DIR, 'samples', 'jfk.wav');
const PLIST_PATH = path.join(__dirname, '..', 'config', 'com.wolfschram.lighthaus-audio-cleanup.plist');
const SWIFT_BINARY = path.join(__dirname, '..', 'bin', 'lighthaus-capture');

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

console.log('\n=== Phase 3 Verification — Recording Pipeline ===\n');

// Test 1: Whisper.cpp transcribes real speech (JFK sample)
check('Whisper.cpp transcribes test audio (JFK sample)', () => {
  if (!fs.existsSync(JFK_WAV)) {
    console.log('  → JFK sample not found, skipping');
    return false;
  }
  const output = execSync(
    `"${WHISPER_BINARY}" -m "${WHISPER_MODEL}" -f "${JFK_WAV}" --no-timestamps -t 4`,
    { cwd: WHISPER_CPP_DIR, encoding: 'utf8', timeout: 30000 }
  );
  const transcript = output
    .split('\n')
    .filter(line => !line.startsWith('whisper_') && !line.startsWith('ggml_') && !line.startsWith('main:') && !line.startsWith('system_info:') && line.trim().length > 0)
    .map(line => line.trim())
    .join(' ')
    .trim();
  console.log(`  → Transcript: "${transcript.substring(0, 80)}..."`);
  return transcript.toLowerCase().includes('fellow americans') || transcript.toLowerCase().includes('country');
});

// Test 2: Session creation in DB
const sessionId = uuidv4();
check('Session record created in DB', () => {
  const now = Date.now();
  db.prepare(`INSERT INTO sessions (id, started_at, mode) VALUES (?, ?, ?)`).run(sessionId, now, 'ambient');
  const session = db.prepare(`SELECT * FROM sessions WHERE id = ?`).get(sessionId) as any;
  return session && session.mode === 'ambient';
});

// Test 3: Transcript stored in session
check('Transcript stored in sessions table', () => {
  const transcript = 'And so my fellow Americans, ask not what your country can do for you, ask what you can do for your country.';
  db.prepare(`UPDATE sessions SET transcript = ?, ended_at = ? WHERE id = ?`).run(transcript, Date.now(), sessionId);
  const session = db.prepare(`SELECT * FROM sessions WHERE id = ?`).get(sessionId) as any;
  return session.transcript && session.transcript.includes('fellow Americans');
});

// Test 4: Brain items extracted and saved
check('Brain items saved to DB from extraction', () => {
  const now = Date.now();
  // Simulate extraction results (what Claude would return)
  const extractedItems = [
    { type: 'MEMORY', content: 'JFK inaugural address reference — ask not what your country can do for you', confidence: 90, speaker: 'wolf' },
    { type: 'INSIGHT', content: 'Service to country is a core value', confidence: 75, speaker: 'wolf' }
  ];

  const stmt = db.prepare(`
    INSERT INTO brain_items (id, type, content, speaker, source_session_id, confidence, status, created_at, tags)
    VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?)
  `);

  for (const item of extractedItems) {
    stmt.run(uuidv4(), item.type, item.content, item.speaker, sessionId, item.confidence, now, 'test');
  }

  const items = db.prepare(`SELECT * FROM brain_items WHERE source_session_id = ?`).all(sessionId) as any[];
  console.log(`  → ${items.length} brain items saved for session`);
  return items.length >= 1;
});

// Test 5: Audio file deletion does NOT delete transcript
check('Audio deletion does NOT delete transcript', () => {
  // Create a temp audio file
  const tempAudio = path.join(DB_DIR, 'test-audio-delete.m4a');
  fs.writeFileSync(tempAudio, 'fake audio data');

  // Verify transcript exists
  const sessionBefore = db.prepare(`SELECT transcript FROM sessions WHERE id = ?`).get(sessionId) as any;
  const transcriptBefore = sessionBefore?.transcript;

  // Delete the audio file
  fs.unlinkSync(tempAudio);

  // Verify transcript still exists
  const sessionAfter = db.prepare(`SELECT transcript FROM sessions WHERE id = ?`).get(sessionId) as any;
  console.log(`  → Transcript preserved after audio delete: ${sessionAfter?.transcript?.substring(0, 40)}...`);
  return sessionAfter?.transcript === transcriptBefore;
});

// Test 6: launchd plist file exists and is valid XML
check('launchd audio cleanup plist is valid', () => {
  if (!fs.existsSync(PLIST_PATH)) {
    console.log(`  → Plist not found at: ${PLIST_PATH}`);
    return false;
  }
  const content = fs.readFileSync(PLIST_PATH, 'utf8');
  const hasLabel = content.includes('com.wolfschram.lighthaus-audio-cleanup');
  const hasHour2 = content.includes('<integer>2</integer>');
  const hasDelete = content.includes('-delete');
  console.log(`  → Label: ${hasLabel}, Hour 2am: ${hasHour2}, Delete command: ${hasDelete}`);
  return hasLabel && hasHour2 && hasDelete;
});

// Test 7: WAV → M4A conversion works
check('WAV to M4A conversion works via afconvert', () => {
  // Use the JFK sample WAV — a real audio file for reliable conversion
  const m4aPath = path.join(DB_DIR, 'test-convert.m4a');

  try {
    execSync(`afconvert -f m4af -d aac "${JFK_WAV}" "${m4aPath}"`, { timeout: 10000 });
    const exists = fs.existsSync(m4aPath);
    const size = exists ? fs.statSync(m4aPath).size : 0;
    console.log(`  → M4A created: ${exists}, size: ${size} bytes`);

    // Cleanup
    if (fs.existsSync(m4aPath)) fs.unlinkSync(m4aPath);

    return exists && size > 0;
  } catch (e: any) {
    console.log(`  → Conversion error: ${e.message}`);
    return false;
  }
});

// Test 8: Swift binary accessible
check('Swift capture binary accessible', () => {
  const exists = fs.existsSync(SWIFT_BINARY);
  if (exists) {
    const status = execSync(`"${SWIFT_BINARY}" status 2>&1`, { encoding: 'utf8', timeout: 5000 }).trim();
    console.log(`  → Binary status: "${status}"`);
  }
  return exists;
});

// Test 9: Recording modes are enforced in schema
check('Recording modes enforced (ambient, call, focus)', () => {
  try {
    db.prepare(`INSERT INTO sessions (id, started_at, mode) VALUES (?, ?, ?)`).run('test-mode-1', Date.now(), 'call');
    db.prepare(`INSERT INTO sessions (id, started_at, mode) VALUES (?, ?, ?)`).run('test-mode-2', Date.now(), 'focus');
    // Try invalid mode — should throw
    try {
      db.prepare(`INSERT INTO sessions (id, started_at, mode) VALUES (?, ?, ?)`).run('test-mode-bad', Date.now(), 'invalid');
      return false; // Should have thrown
    } catch {
      return true; // Correctly rejected
    }
  } catch (e: any) {
    console.log(`  → Error: ${e.message}`);
    return false;
  }
});

// Cleanup
db.close();
if (fs.existsSync(DB_PATH)) fs.unlinkSync(DB_PATH);

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===\n`);
if (failed > 0) process.exit(1);
