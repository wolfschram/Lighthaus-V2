/**
 * Environment configuration.
 * Reads ANTHROPIC_API_KEY from process.env — never hardcoded.
 */
import * as fs from 'fs';
import * as path from 'path';

export function loadEnv(): void {
  const base = path.join(__dirname, '..', '..', '..', '..');
  const candidates = [
    path.join(base, '.env'),
    path.join(base, 'config', '.env'),
    path.join(base, '..', '.env'),
  ];
  const envPath = candidates.find(p => fs.existsSync(p));
  if (!envPath) {
    console.warn('[env] No .env file found. Checked:', candidates);
    return;
  }
  console.log('[env] Loading from:', envPath);
  const lines = fs.readFileSync(envPath, 'utf8').split('\n');
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed && !trimmed.startsWith('#')) {
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx > 0) {
        const key = trimmed.substring(0, eqIdx).trim();
        const value = trimmed.substring(eqIdx + 1).trim();
        if (!process.env[key]) {
          process.env[key] = value;
        }
      }
    }
  }
}

export function getAnthropicApiKey(): string {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key || key === 'your-api-key-here') {
    throw new Error('ANTHROPIC_API_KEY not set. Add it to .env or set as environment variable.');
  }
  return key;
}
