import Database from 'better-sqlite3';
import * as sqliteVec from 'sqlite-vec';
import path from 'path';
import fs from 'fs';
import os from 'os';

const DB_DIR = path.join(os.homedir(), 'Lighthaus');
const DB_PATH = path.join(DB_DIR, 'lighthaus.db');

let db: Database.Database | null = null;

export function getDbPath(): string {
  return DB_PATH;
}

export function openDatabase(): Database.Database {
  if (db) return db;

  // Ensure directory exists
  if (!fs.existsSync(DB_DIR)) {
    fs.mkdirSync(DB_DIR, { recursive: true });
  }

  db = new Database(DB_PATH);

  // Enable WAL mode for better concurrent read performance
  db.pragma('journal_mode = WAL');

  // Load sqlite-vec extension
  sqliteVec.load(db);

  // Run schema creation
  createSchema(db);

  return db;
}

function createSchema(db: Database.Database): void {
  db.exec(`
    -- Session: every recording session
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

    -- Brain items: everything extracted from audio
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

    -- People Wolf knows
    CREATE TABLE IF NOT EXISTS people (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      role TEXT,
      company TEXT,
      last_contact INTEGER,
      notes TEXT,
      promise_count INTEGER DEFAULT 0
    );

    -- Active projects
    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','stalled','complete')),
      last_touched INTEGER,
      importance INTEGER CHECK(importance BETWEEN 1 AND 5),
      notes TEXT
    );

    -- Accountability events fired
    CREATE TABLE IF NOT EXISTS accountability_log (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL CHECK(type IN ('drift_alert','promise_reminder','project_nudge','spiral_detector','morning_brief','end_of_day','surprise_nudge')),
      content TEXT NOT NULL,
      fired_at INTEGER NOT NULL,
      acknowledged INTEGER DEFAULT 0
    );

    -- Indexes
    CREATE INDEX IF NOT EXISTS idx_brain_items_type ON brain_items(type);
    CREATE INDEX IF NOT EXISTS idx_brain_items_status ON brain_items(status);
    CREATE INDEX IF NOT EXISTS idx_brain_items_created ON brain_items(created_at);
    CREATE INDEX IF NOT EXISTS idx_sessions_started ON sessions(started_at);
    CREATE INDEX IF NOT EXISTS idx_people_name ON people(name);
    CREATE INDEX IF NOT EXISTS idx_projects_status ON projects(status);
  `);

  // Create vector table for brain item embeddings
  db.exec(`CREATE VIRTUAL TABLE IF NOT EXISTS brain_vectors USING vec0(embedding float[1536])`);
}

export function closeDatabase(): void {
  if (db) {
    db.close();
    db = null;
  }
}

export function getDatabase(): Database.Database {
  if (!db) {
    return openDatabase();
  }
  return db;
}
