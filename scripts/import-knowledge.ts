/**
 * Knowledge Import Script
 * One-time import of existing markdown files into brain_items as MEMORY type.
 * Runs only if brain_items count is 0 (first launch guard).
 *
 * Sources:
 * 1. ~/Documents/ACTIVE/lighthaus/ — project history, specs
 * 2. ~/Documents/ACTIVE/ATHOS/ — philosophy, leadership content
 * 3. ~/Documents/ACTIVE/job-pipeline/ — job search, cover letters
 * 4. ~/Documents/ACTIVE/archive-35/ — Archive-35 project docs
 * 5. ~/Documents/ACTIVE/2110/ — 2110 Buddy project docs
 * 6. ~/Documents/ACTIVE/lighthaus/Knollage from Nate / — all markdown files
 */
import Database from 'better-sqlite3';
import * as sqliteVec from 'sqlite-vec';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { randomUUID } from 'crypto';

// Load .env if it exists
import { fileURLToPath } from 'url';
const __script_filename = fileURLToPath(import.meta.url);
const __script_dirname = path.dirname(__script_filename);
const envPath = path.join(__script_dirname, '..', '.env');
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
    const trimmed = line.trim();
    if (trimmed && !trimmed.startsWith('#')) {
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx > 0) {
        const key = trimmed.substring(0, eqIdx).trim();
        const value = trimmed.substring(eqIdx + 1).trim();
        if (!process.env[key]) process.env[key] = value;
      }
    }
  }
}

const DB_DIR = path.join(os.homedir(), 'Lighthaus');
const DB_PATH = path.join(DB_DIR, 'lighthaus.db');

// Skip patterns
const SKIP_DIRS = ['node_modules', '.git', 'dist', '.next', '.cache', '__pycache__', 'vendor'];
const SKIP_EXTENSIONS = ['.zip', '.png', '.jpg', '.jpeg', '.gif', '.svg', '.ico', '.webp',
  '.mp3', '.mp4', '.wav', '.m4a', '.aac', '.mov', '.avi',
  '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx',
  '.bin', '.exe', '.dmg', '.pkg', '.tar', '.gz', '.bz2',
  '.db', '.sqlite', '.db-wal', '.db-shm', '.lock', '.DS_Store'];

// Source folders with their tag names
const SOURCES: { folder: string; tag: string }[] = [
  { folder: path.join(os.homedir(), 'Documents/ACTIVE/lighthaus'), tag: 'lighthaus' },
  { folder: path.join(os.homedir(), 'Documents/ACTIVE/ATHOS'), tag: 'ATHOS' },
  { folder: path.join(os.homedir(), 'Documents/ACTIVE/job-pipeline'), tag: 'job-pipeline' },
  { folder: path.join(os.homedir(), 'Documents/ACTIVE/archive-35'), tag: 'archive-35' },
  { folder: path.join(os.homedir(), 'Documents/ACTIVE/2110'), tag: '2110' },
  { folder: path.join(os.homedir(), 'Documents/ACTIVE/lighthaus/Knollage from Nate '), tag: 'nate-knowledge' },
];

// ─────────────────────────────────────────────────────
// FILE DISCOVERY
// ─────────────────────────────────────────────────────

function findMarkdownFiles(dir: string): string[] {
  const results: string[] = [];

  function walk(current: string): void {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      const fullPath = path.join(current, entry.name);

      if (entry.isDirectory()) {
        if (SKIP_DIRS.includes(entry.name)) continue;
        walk(fullPath);
      } else if (entry.isFile()) {
        const ext = path.extname(entry.name).toLowerCase();
        if (ext === '.md' || ext === '.txt') {
          // Skip files that are too large (>100KB) or too small (<10 bytes)
          try {
            const stat = fs.statSync(fullPath);
            if (stat.size > 100000 || stat.size < 10) continue;
          } catch {
            continue;
          }
          results.push(fullPath);
        }
      }
    }
  }

  walk(dir);
  return results;
}

// ─────────────────────────────────────────────────────
// EXTRACTION (Claude API)
// ─────────────────────────────────────────────────────

async function extractMemoryItems(
  content: string,
  sourceFile: string,
  apiKey: string
): Promise<Array<{ content: string; confidence: number }>> {
  const truncated = content.substring(0, 6000); // Stay within token limits

  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 2048,
        system: `You are a knowledge extraction engine. Given a document, extract key facts, decisions, people mentioned, project details, and promises as individual memory items. Each item should be a standalone fact that is useful as context in future conversations. Return a JSON array of objects: [{"content": "the extracted fact", "confidence": 90}]. Return 3-10 items per document. No prose, only JSON.`,
        messages: [{
          role: 'user',
          content: `Extract key knowledge from this document (source: ${path.basename(sourceFile)}):\n\n${truncated}`
        }]
      })
    });

    if (!response.ok) {
      console.error(`  [extract] API error ${response.status} for ${path.basename(sourceFile)}`);
      return [];
    }

    const data = await response.json() as any;
    const text = data.content?.[0]?.text || '';
    const jsonStr = text.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
    const items = JSON.parse(jsonStr);
    return items.filter((i: any) => i.content && typeof i.confidence === 'number');
  } catch (err: any) {
    console.error(`  [extract] Failed for ${path.basename(sourceFile)}: ${err.message}`);
    return [];
  }
}

// ─────────────────────────────────────────────────────
// MAIN
// ─────────────────────────────────────────────────────

// ─────────────────────────────────────────────────────
// LOCAL EXTRACTION (no API needed)
// Splits document into meaningful paragraph-level chunks
// ─────────────────────────────────────────────────────

function extractLocal(content: string): Array<{ content: string; confidence: number }> {
  const items: Array<{ content: string; confidence: number }> = [];

  // Split on headings and double newlines
  const sections = content.split(/(?=^#{1,3}\s)|(?:\n\n)/m)
    .map(s => s.trim())
    .filter(s => s.length > 30 && s.length < 2000);

  for (const section of sections.slice(0, 10)) {
    // Clean markdown syntax
    const cleaned = section
      .replace(/^#{1,6}\s+/gm, '')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/[*_`~]/g, '')
      .replace(/\|[^\n]+\|/g, '')
      .replace(/^[-*]\s+/gm, '')
      .trim();

    if (cleaned.length > 30) {
      items.push({ content: cleaned.substring(0, 500), confidence: 80 });
    }
  }

  return items;
}

async function main(): Promise<void> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  const useApi = apiKey && apiKey !== 'your-api-key-here';

  if (useApi) {
    console.log('Using Claude API for extraction');
  } else {
    console.log('ANTHROPIC_API_KEY not set — using local paragraph extraction (re-run with API key for richer results)');
  }

  // Open database
  if (!fs.existsSync(DB_PATH)) {
    console.error(`Database not found at ${DB_PATH}. Run the app first to create it.`);
    process.exit(1);
  }

  const db = new Database(DB_PATH);
  db.pragma('journal_mode = WAL');
  sqliteVec.load(db);

  // First launch guard — only run if brain_items is empty
  const count = (db.prepare('SELECT COUNT(*) as cnt FROM brain_items').get() as any)?.cnt || 0;
  if (count > 0) {
    console.log(`brain_items already has ${count} items. Skipping import (first launch guard).`);
    console.log('To force re-import, delete all brain_items first.');
    db.close();
    return;
  }

  console.log('=== Lighthaus Knowledge Import ===\n');

  const insertStmt = db.prepare(`
    INSERT INTO brain_items (id, type, content, speaker, confidence, status, created_at, tags)
    VALUES (?, 'MEMORY', ?, 'wolf', ?, 'active', ?, ?)
  `);

  let totalFiles = 0;
  let totalItems = 0;
  let totalErrors = 0;

  for (const source of SOURCES) {
    if (!fs.existsSync(source.folder)) {
      console.log(`[skip] Folder not found: ${source.folder}`);
      continue;
    }

    const files = findMarkdownFiles(source.folder);
    console.log(`\n[${source.tag}] Found ${files.length} files in ${source.folder}`);

    for (const file of files) {
      const relativePath = path.relative(source.folder, file);
      process.stdout.write(`  Processing: ${relativePath}...`);

      try {
        const content = fs.readFileSync(file, 'utf8');
        if (content.trim().length < 20) {
          console.log(' (too short, skipped)');
          continue;
        }

        let items: Array<{ content: string; confidence: number }>;
        if (useApi) {
          items = await extractMemoryItems(content, file, apiKey!);
          // Rate limit — avoid hitting API limits
          await new Promise(resolve => setTimeout(resolve, 500));
        } else {
          items = extractLocal(content);
        }

        if (items.length === 0) {
          console.log(' (no items extracted)');
          totalErrors++;
          continue;
        }

        const now = Date.now();
        for (const item of items) {
          insertStmt.run(
            randomUUID(),
            item.content,
            item.confidence || 90,
            now,
            source.tag
          );
          totalItems++;
        }

        console.log(` ${items.length} items`);
        totalFiles++;
      } catch (err: any) {
        console.log(` ERROR: ${err.message}`);
        totalErrors++;
      }
    }
  }

  db.close();

  console.log('\n=== Import Complete ===');
  console.log(`Files processed: ${totalFiles}`);
  console.log(`Items inserted:  ${totalItems}`);
  console.log(`Errors:          ${totalErrors}`);
}

main().catch(err => {
  console.error('Import failed:', err);
  process.exit(1);
});
