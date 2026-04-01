/**
 * Push-to-Talk Service
 * Handles Cmd+Shift+Space hold-to-record flow.
 * Records to temp file → Whisper.cpp → injects brain context → Claude API → overlay response.
 */
import { spawn, ChildProcess, execSync } from 'child_process';
import * as path from 'path';
import * as fs from 'fs';
import * as os from 'os';
import { transcribeAudio } from './transcription';
import { getAnthropicApiKey } from './env';
import Database from 'better-sqlite3';

const SWIFT_BINARY = (() => {
  const devPath = path.join(__dirname, '..', '..', '..', 'bin', 'lighthaus-capture');
  const distPath = path.join(__dirname, '..', '..', '..', '..', 'bin', 'lighthaus-capture');
  return require('fs').existsSync(devPath) ? devPath : distPath;
})();
const TEMP_DIR = path.join(os.tmpdir(), 'lighthaus-ptt');

let pttProcess: ChildProcess | null = null;
let pttWavPath: string | null = null;
let pttStartTime: number | null = null;

export function ensureTempDir(): void {
  if (!fs.existsSync(TEMP_DIR)) {
    fs.mkdirSync(TEMP_DIR, { recursive: true });
  }
}

/**
 * Start PTT recording (called on hotkey press).
 */
export function startPTT(): { success: boolean; error?: string } {
  if (pttProcess) {
    return { success: false, error: 'PTT already recording' };
  }

  ensureTempDir();
  const sessionId = Date.now().toString();
  pttWavPath = path.join(TEMP_DIR, `ptt-${sessionId}.wav`);

  try {
    pttProcess = spawn(SWIFT_BINARY, ['start', '--output', pttWavPath], {
      stdio: ['pipe', 'pipe', 'pipe']
    });

    pttProcess.on('error', (err) => {
      console.error('[ptt] Process error:', err.message);
      pttProcess = null;
    });

    pttStartTime = Date.now();
    console.log('[ptt] Recording started');
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

/**
 * Stop PTT recording (called on hotkey release).
 * Returns the transcribed text.
 */
export async function stopPTT(): Promise<{ success: boolean; text?: string; error?: string }> {
  if (!pttProcess || !pttWavPath) {
    return { success: false, error: 'No PTT recording in progress' };
  }

  const wavPath = pttWavPath;

  try {
    // Stop the Swift binary
    spawn(SWIFT_BINARY, ['stop'], { stdio: 'ignore' });

    await new Promise<void>((resolve) => {
      if (pttProcess) {
        pttProcess.on('exit', () => resolve());
        setTimeout(() => {
          if (pttProcess) pttProcess.kill('SIGTERM');
          resolve();
        }, 2000);
      } else {
        resolve();
      }
    });

    pttProcess = null;
    pttWavPath = null;
    pttStartTime = null;

    // Transcribe the recorded audio
    if (!fs.existsSync(wavPath)) {
      return { success: false, error: 'Recording file not found' };
    }

    const result = await transcribeAudio(wavPath);

    // Clean up temp file
    try { fs.unlinkSync(wavPath); } catch {}

    if (!result.success) {
      return { success: false, error: result.error };
    }

    return { success: true, text: result.transcript || '' };
  } catch (err: any) {
    pttProcess = null;
    pttWavPath = null;
    return { success: false, error: err.message };
  }
}

/**
 * Get brain context for injection with PTT queries.
 * Returns: open promises, today's calendar, active projects, recent brain items.
 */
export function getBrainContext(db: Database.Database): string {
  const now = Date.now();
  const oneDayAgo = now - (24 * 60 * 60 * 1000);

  const promises = db.prepare(
    `SELECT content FROM brain_items WHERE type = 'PROMISE' AND status = 'active' ORDER BY created_at DESC LIMIT 5`
  ).all() as any[];

  const projects = db.prepare(
    `SELECT name, status FROM projects WHERE status = 'active' ORDER BY importance DESC LIMIT 5`
  ).all() as any[];

  const recentItems = db.prepare(
    `SELECT type, content FROM brain_items WHERE created_at > ? ORDER BY created_at DESC LIMIT 5`
  ).all(oneDayAgo) as any[];

  let context = 'Context for this query:\n';
  context += `- Open promises: ${promises.length > 0 ? promises.map(p => p.content).join('; ') : 'none'}\n`;
  context += `- Today\'s calendar: [from Google Calendar OAuth]\n`;
  context += `- Active projects: ${projects.length > 0 ? projects.map(p => p.name).join(', ') : 'none'}\n`;
  context += `- Recent brain items (last 5): ${recentItems.length > 0 ? recentItems.map(i => `[${i.type}] ${i.content}`).join('; ') : 'none'}\n`;

  return context;
}

/**
 * Send PTT query to Claude with brain context.
 * Returns the full response text.
 */
export async function queryWithContext(
  query: string,
  db: Database.Database
): Promise<string> {
  const apiKey = getAnthropicApiKey();
  const context = getBrainContext(db);

  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01'
    },
    body: JSON.stringify({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 1024,
      system: `You are Wolf's personal AI assistant (Lighthaus). Answer concisely. First line must be 15 words or fewer — this appears in a small overlay. Additional detail follows after a blank line.\n\n${context}`,
      messages: [{
        role: 'user',
        content: query
      }]
    })
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Claude API error: ${response.status} ${errText}`);
  }

  const data = await response.json() as any;
  return data.content?.[0]?.text || 'No response';
}

export function isPTTRecording(): boolean {
  return pttProcess !== null;
}
