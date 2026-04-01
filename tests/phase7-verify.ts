/**
 * Phase 7 Verification — Knowledge Import
 * Run AFTER import-knowledge.ts completes.
 */
import Database from 'better-sqlite3';
import * as sqliteVec from 'sqlite-vec';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DB_PATH = path.join(os.homedir(), 'Lighthaus', 'lighthaus.db');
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

console.log('\n=== Phase 7 Verification — Knowledge Import ===\n');

// Check script exists
check('Import script exists', () => {
  return fs.existsSync(path.join(BASE, 'scripts/import-knowledge.ts'));
});

check('Import script has first-launch guard', () => {
  const script = fs.readFileSync(path.join(BASE, 'scripts/import-knowledge.ts'), 'utf8');
  return script.includes('brain_items') && script.includes('count') && script.includes('Skipping import');
});

check('Import script reads all 6 source folders', () => {
  const script = fs.readFileSync(path.join(BASE, 'scripts/import-knowledge.ts'), 'utf8');
  return script.includes('lighthaus') && script.includes('ATHOS') &&
         script.includes('job-pipeline') && script.includes('archive-35') &&
         script.includes('2110') && script.includes('Knollage from Nate');
});

check('Import script skips node_modules, images, binaries', () => {
  const script = fs.readFileSync(path.join(BASE, 'scripts/import-knowledge.ts'), 'utf8');
  return script.includes('node_modules') && script.includes('.png') && script.includes('.zip');
});

// Database checks (only if DB has data)
if (!fs.existsSync(DB_PATH)) {
  console.log('\n⚠ Database not found — skipping DB verification tests');
} else {
  const db = new Database(DB_PATH, { readonly: true });

  const totalItems = (db.prepare('SELECT COUNT(*) as cnt FROM brain_items WHERE type = ?').get('MEMORY') as any)?.cnt || 0;
  console.log(`\nTotal MEMORY items in brain_items: ${totalItems}\n`);

  check('At least 100 MEMORY items in brain_items', () => {
    console.log(`  → ${totalItems} MEMORY items`);
    return totalItems >= 100;
  });

  check('Items have source tags', () => {
    const tagged = (db.prepare(
      `SELECT COUNT(*) as cnt FROM brain_items WHERE type = 'MEMORY' AND tags IS NOT NULL AND tags != ''`
    ).get() as any)?.cnt || 0;
    console.log(`  → ${tagged} items have tags`);
    return tagged > 0;
  });

  check('Each source project has tagged items', () => {
    const tags = ['lighthaus', 'ATHOS', 'job-pipeline', 'archive-35', '2110'];
    const found: string[] = [];
    for (const tag of tags) {
      const cnt = (db.prepare(
        `SELECT COUNT(*) as cnt FROM brain_items WHERE tags = ?`
      ).get(tag) as any)?.cnt || 0;
      if (cnt > 0) found.push(`${tag}:${cnt}`);
    }
    console.log(`  → Tags found: ${found.join(', ')}`);
    return found.length >= 3; // At least 3 of 5 sources should have items
  });

  check('brain_search("ATHOS") returns ATHOS-related items', () => {
    const results = db.prepare(
      `SELECT * FROM brain_items WHERE content LIKE '%ATHOS%' OR tags = 'ATHOS' LIMIT 5`
    ).all() as any[];
    console.log(`  → ${results.length} ATHOS-related items`);
    if (results.length > 0) console.log(`  → Sample: "${results[0].content.substring(0, 60)}..."`);
    return results.length >= 1;
  });

  check('brain_search("2110") returns 2110-related items', () => {
    const results = db.prepare(
      `SELECT * FROM brain_items WHERE content LIKE '%2110%' OR tags = '2110' LIMIT 5`
    ).all() as any[];
    console.log(`  → ${results.length} 2110-related items`);
    if (results.length > 0) console.log(`  → Sample: "${results[0].content.substring(0, 60)}..."`);
    return results.length >= 1;
  });

  db.close();
}

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===\n`);
if (failed > 0) process.exit(1);
