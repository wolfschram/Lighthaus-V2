/**
 * File Ingest Engine — Phase 8
 * Allows Wolf to feed any file or URL into the brain via drag-and-drop, paste, or folder watch.
 * Supports: md, txt, pdf, docx, pptx, xlsx, html, eml, audio, zip, URLs.
 * Images are skipped (no OCR).
 */
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { execSync } from 'child_process';
import { v4 as uuidv4 } from 'uuid';
import Database from 'better-sqlite3';
import { extractFromTranscript, saveExtractedItems } from './extraction';
import { transcribeAudio } from './transcription';
import { getAnthropicApiKey } from './env';

const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50MB
const MAX_UNZIP_SIZE = 200 * 1024 * 1024; // 200MB
const MAX_URL_TEXT_SIZE = 500 * 1024; // 500KB

export interface IngestResult {
  success: boolean;
  filename: string;
  itemsInserted: number;
  error?: string;
}

/** Supported file extensions mapped to their extraction method */
const SUPPORTED_EXTENSIONS: Record<string, string> = {
  '.md': 'text', '.markdown': 'text',
  '.txt': 'text',
  '.pdf': 'pdf',
  '.docx': 'docx', '.doc': 'docx',
  '.pptx': 'pptx', '.ppt': 'pptx',
  '.xlsx': 'xlsx', '.xls': 'xlsx',
  '.html': 'html', '.htm': 'html',
  '.eml': 'eml', '.mbox': 'eml',
  '.mp3': 'audio', '.m4a': 'audio', '.wav': 'audio', '.ogg': 'audio',
  '.jpg': 'skip', '.jpeg': 'skip', '.png': 'skip', '.webp': 'skip',
  '.zip': 'zip',
};

/**
 * Determine if a file extension is supported.
 */
export function isSupportedFile(filePath: string): boolean {
  const ext = path.extname(filePath).toLowerCase();
  return ext in SUPPORTED_EXTENSIONS && SUPPORTED_EXTENSIONS[ext] !== 'skip';
}

/**
 * Ingest a single file into the brain.
 */
export async function ingestFile(
  db: Database.Database,
  filePath: string
): Promise<IngestResult> {
  const filename = path.basename(filePath);

  try {
    // Check file exists
    if (!fs.existsSync(filePath)) {
      return { success: false, filename, itemsInserted: 0, error: 'File not found' };
    }

    // Check file size
    const stat = fs.statSync(filePath);
    if (stat.size > MAX_FILE_SIZE) {
      return { success: false, filename, itemsInserted: 0, error: `File exceeds 50MB limit (${Math.round(stat.size / 1024 / 1024)}MB)` };
    }

    const ext = path.extname(filePath).toLowerCase();
    const method = SUPPORTED_EXTENSIONS[ext];

    if (!method) {
      return { success: false, filename, itemsInserted: 0, error: `Unsupported file type: ${ext}` };
    }

    if (method === 'skip') {
      return { success: false, filename, itemsInserted: 0, error: `Image files are not supported for ingest (no OCR)` };
    }

    // Extract text based on file type
    let text: string;

    switch (method) {
      case 'text':
        text = extractText(filePath);
        break;
      case 'pdf':
        text = await extractPdf(filePath);
        break;
      case 'docx':
        text = await extractDocx(filePath);
        break;
      case 'pptx':
        text = await extractPptx(filePath);
        break;
      case 'xlsx':
        text = extractXlsx(filePath);
        break;
      case 'html':
        text = extractHtml(filePath);
        break;
      case 'eml':
        text = extractEml(filePath);
        break;
      case 'audio':
        return await ingestAudio(db, filePath, filename);
      case 'zip':
        return await ingestZip(db, filePath, filename);
      default:
        return { success: false, filename, itemsInserted: 0, error: `Unknown extraction method: ${method}` };
    }

    if (!text || text.trim().length < 10) {
      return { success: false, filename, itemsInserted: 0, error: 'No extractable text found in file' };
    }

    // Run extraction pipeline
    const count = await runIngestExtraction(db, text, filename);
    return { success: true, filename, itemsInserted: count };

  } catch (err: any) {
    console.error(`[ingest] Failed to ingest ${filename}:`, err.message);
    return { success: false, filename, itemsInserted: 0, error: err.message };
  }
}

/**
 * Ingest a URL — fetch page, strip HTML, extract text, run through extraction.
 */
export async function ingestUrl(
  db: Database.Database,
  url: string
): Promise<IngestResult> {
  try {
    // Validate URL
    new URL(url); // throws if invalid

    const response = await fetch(url, {
      headers: { 'User-Agent': 'Lighthaus/2.0 (personal brain)' },
      signal: AbortSignal.timeout(30000),
    });

    if (!response.ok) {
      return { success: false, filename: url, itemsInserted: 0, error: `HTTP ${response.status}` };
    }

    const contentType = response.headers.get('content-type') || '';
    let text: string;

    if (contentType.includes('text/html') || contentType.includes('application/xhtml')) {
      const html = await response.text();
      text = stripHtmlTags(html);
    } else if (contentType.includes('text/')) {
      text = await response.text();
    } else {
      return { success: false, filename: url, itemsInserted: 0, error: `Unsupported content type: ${contentType}` };
    }

    // Truncate if too large
    if (text.length > MAX_URL_TEXT_SIZE) {
      text = text.substring(0, MAX_URL_TEXT_SIZE);
    }

    if (!text || text.trim().length < 10) {
      return { success: false, filename: url, itemsInserted: 0, error: 'No extractable text from URL' };
    }

    const count = await runIngestExtraction(db, text, url);
    return { success: true, filename: url, itemsInserted: count };

  } catch (err: any) {
    return { success: false, filename: url, itemsInserted: 0, error: err.message };
  }
}

// ── Text extraction functions ──

function extractText(filePath: string): string {
  return fs.readFileSync(filePath, 'utf8');
}

async function extractPdf(filePath: string): Promise<string> {
  // Try pdftotext (macOS built-in via poppler or xpdf) first, fall back to pdf-parse
  try {
    const result = execSync(`pdftotext "${filePath}" -`, {
      timeout: 30000,
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    if (result.trim().length > 0) return result;
  } catch {
    // pdftotext not available, use pdf-parse
  }

  const pdfParse = require('pdf-parse');
  const buffer = fs.readFileSync(filePath);
  const data = await pdfParse(buffer);
  return data.text || '';
}

async function extractDocx(filePath: string): Promise<string> {
  const mammoth = require('mammoth');
  const buffer = fs.readFileSync(filePath);
  const result = await mammoth.extractRawText({ buffer });
  return result.value || '';
}

async function extractPptx(filePath: string): Promise<string> {
  // Use xlsx package to read pptx as a zip of XML — extract slide text
  // pptx files are zip archives with XML slides
  const AdmZip = getAdmZipFromXlsx();
  if (!AdmZip) {
    // Fallback: try reading as zip and extracting XML text
    return extractPptxViaZip(filePath);
  }
  return extractPptxViaZip(filePath);
}

function extractPptxViaZip(filePath: string): string {
  // pptx is a zip with ppt/slides/slide*.xml files
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lighthaus-pptx-'));
  try {
    execSync(`unzip -o -q "${filePath}" -d "${tmpDir}"`, { timeout: 30000 });

    const slidesDir = path.join(tmpDir, 'ppt', 'slides');
    if (!fs.existsSync(slidesDir)) return '';

    const slideFiles = fs.readdirSync(slidesDir)
      .filter(f => f.startsWith('slide') && f.endsWith('.xml'))
      .sort();

    const texts: string[] = [];
    for (const slideFile of slideFiles) {
      const xml = fs.readFileSync(path.join(slidesDir, slideFile), 'utf8');
      // Extract text content from XML tags like <a:t>...</a:t>
      const matches = xml.match(/<a:t>([^<]*)<\/a:t>/g);
      if (matches) {
        const slideText = matches.map(m => m.replace(/<\/?a:t>/g, '')).join(' ');
        texts.push(slideText);
      }
    }

    return texts.join('\n\n');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

function getAdmZipFromXlsx(): any {
  // xlsx package doesn't expose AdmZip — return null
  return null;
}

function extractXlsx(filePath: string): string {
  const XLSX = require('xlsx');
  const workbook = XLSX.readFile(filePath);
  const texts: string[] = [];

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    // Convert sheet to array of arrays — text only
    const rows: string[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: false });
    for (const row of rows) {
      const rowText = row.filter(Boolean).join(' | ');
      if (rowText.trim()) texts.push(rowText);
    }
  }

  return texts.join('\n');
}

function extractHtml(filePath: string): string {
  const html = fs.readFileSync(filePath, 'utf8');
  return stripHtmlTags(html);
}

function stripHtmlTags(html: string): string {
  // Remove script, style, nav, footer, sidebar content
  let cleaned = html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<nav[\s\S]*?<\/nav>/gi, '')
    .replace(/<footer[\s\S]*?<\/footer>/gi, '')
    .replace(/<aside[\s\S]*?<\/aside>/gi, '')
    .replace(/<header[\s\S]*?<\/header>/gi, '');

  // Try to extract body content
  const bodyMatch = cleaned.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  if (bodyMatch) {
    cleaned = bodyMatch[1];
  }

  // Strip remaining tags and decode entities
  cleaned = cleaned
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();

  return cleaned;
}

function extractEml(filePath: string): string {
  const raw = fs.readFileSync(filePath, 'utf8');
  const lines = raw.split('\n');
  const parts: string[] = [];

  let inBody = false;
  let subject = '';
  let from = '';
  let date = '';

  for (const line of lines) {
    if (!inBody) {
      if (line.toLowerCase().startsWith('subject:')) {
        subject = line.substring(8).trim();
      } else if (line.toLowerCase().startsWith('from:')) {
        from = line.substring(5).trim();
      } else if (line.toLowerCase().startsWith('date:')) {
        date = line.substring(5).trim();
      } else if (line.trim() === '') {
        inBody = true;
      }
    } else {
      parts.push(line);
    }
  }

  const body = stripHtmlTags(parts.join('\n'));
  return `From: ${from}\nDate: ${date}\nSubject: ${subject}\n\n${body}`;
}

// ── Audio ingest ──

async function ingestAudio(
  db: Database.Database,
  filePath: string,
  filename: string
): Promise<IngestResult> {
  // Route through existing transcription pipeline
  const result = await transcribeAudio(filePath);

  if (!result.success || !result.transcript || result.transcript.trim().length < 10) {
    return {
      success: false,
      filename,
      itemsInserted: 0,
      error: result.error || 'Transcription produced no text',
    };
  }

  const count = await runIngestExtraction(db, result.transcript, filename);
  return { success: true, filename, itemsInserted: count };
}

// ── ZIP ingest ──

async function ingestZip(
  db: Database.Database,
  filePath: string,
  filename: string
): Promise<IngestResult> {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lighthaus-zip-'));

  try {
    // Unzip
    execSync(`unzip -o -q "${filePath}" -d "${tmpDir}"`, { timeout: 60000 });

    // Check total unzipped size
    const totalSize = getDirSize(tmpDir);
    if (totalSize > MAX_UNZIP_SIZE) {
      return {
        success: false,
        filename,
        itemsInserted: 0,
        error: `Unzipped size exceeds 200MB limit (${Math.round(totalSize / 1024 / 1024)}MB)`,
      };
    }

    // Find all supported files inside
    const files = findSupportedFiles(tmpDir);
    let totalItems = 0;

    for (const innerFile of files) {
      const result = await ingestFile(db, innerFile);
      if (result.success) {
        totalItems += result.itemsInserted;
      }
    }

    return { success: true, filename, itemsInserted: totalItems };
  } catch (err: any) {
    return { success: false, filename, itemsInserted: 0, error: `ZIP extraction failed: ${err.message}` };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

// ── Helpers ──

function getDirSize(dirPath: string): number {
  let total = 0;
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      total += getDirSize(fullPath);
    } else {
      total += fs.statSync(fullPath).size;
    }
  }
  return total;
}

function findSupportedFiles(dirPath: string): string[] {
  const results: string[] = [];
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.name === 'node_modules' || entry.name === '__MACOSX') continue;

    if (entry.isDirectory()) {
      results.push(...findSupportedFiles(fullPath));
    } else if (isSupportedFile(fullPath)) {
      results.push(fullPath);
    }
  }

  return results;
}

/**
 * Run extraction on ingested text and save to DB.
 * Tags each item with source filename and 'ingest'.
 */
async function runIngestExtraction(
  db: Database.Database,
  text: string,
  sourceFilename: string
): Promise<number> {
  const apiKey = getAnthropicApiKey();
  const items = await extractFromTranscript(text, apiKey);

  if (items.length === 0) return 0;

  // Add ingest and source tags to each item
  const taggedItems = items.map(item => ({
    ...item,
    tags: [item.tags, sourceFilename, 'ingest'].filter(Boolean).join(','),
  }));

  // Use a synthetic session ID for ingested items
  const sessionId = `ingest-${uuidv4()}`;
  return saveExtractedItems(db, taggedItems, sessionId);
}

// ── Folder watch ──

let folderWatcher: fs.FSWatcher | null = null;

/**
 * Start watching ~/Lighthaus/inbox/ for new files.
 * Any file dropped there is auto-ingested and removed on success.
 */
export function startInboxWatch(db: Database.Database): void {
  const inboxDir = path.join(os.homedir(), 'Lighthaus', 'inbox');

  if (!fs.existsSync(inboxDir)) {
    fs.mkdirSync(inboxDir, { recursive: true });
  }

  if (folderWatcher) {
    folderWatcher.close();
  }

  console.log(`[ingest] Watching inbox: ${inboxDir}`);

  folderWatcher = fs.watch(inboxDir, async (eventType, fileName) => {
    if (eventType !== 'rename' || !fileName) return;

    const filePath = path.join(inboxDir, fileName);

    // Small delay to ensure file write is complete
    await new Promise(resolve => setTimeout(resolve, 1000));

    if (!fs.existsSync(filePath)) return; // File was removed, not added
    if (!isSupportedFile(filePath)) {
      console.log(`[ingest] Skipping unsupported file in inbox: ${fileName}`);
      return;
    }

    console.log(`[ingest] Auto-ingesting from inbox: ${fileName}`);
    const result = await ingestFile(db, filePath);

    if (result.success) {
      console.log(`[ingest] Inbox ingest complete: ${fileName} → ${result.itemsInserted} items`);
    } else {
      console.error(`[ingest] Inbox ingest failed: ${fileName} → ${result.error}`);
    }
  });
}

export function stopInboxWatch(): void {
  if (folderWatcher) {
    folderWatcher.close();
    folderWatcher = null;
    console.log('[ingest] Inbox watch stopped');
  }
}
