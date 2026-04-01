/**
 * Audio Capture Service
 * Wraps the existing Swift binary (lighthaus-capture) for recording.
 * Binary outputs WAV only — we convert to M4A immediately after stop.
 */
import { spawn, execSync, ChildProcess } from 'child_process';
import * as path from 'path';
import * as fs from 'fs';
import os from 'os';

const SWIFT_BINARY = (() => {
  const devPath = path.join(__dirname, '..', '..', '..', 'bin', 'lighthaus-capture');
  const distPath = path.join(__dirname, '..', '..', '..', '..', 'bin', 'lighthaus-capture');
  return require('fs').existsSync(devPath) ? devPath : distPath;
})();
const RECORDINGS_BASE = path.join(os.homedir(), 'Lighthaus', 'recordings');

export type RecordingMode = 'ambient' | 'call' | 'focus' | 'off';

interface RecordingState {
  mode: RecordingMode;
  sessionId: string | null;
  wavPath: string | null;
  m4aPath: string | null;
  process: ChildProcess | null;
  startedAt: number | null;
}

const state: RecordingState = {
  mode: 'off',
  sessionId: null,
  wavPath: null,
  m4aPath: null,
  process: null,
  startedAt: null
};

function getRecordingDir(): string {
  const now = new Date();
  const year = now.getFullYear().toString();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const dir = path.join(RECORDINGS_BASE, year, month, day);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

export function startRecording(sessionId: string, mode: RecordingMode): { success: boolean; error?: string } {
  if (state.process) {
    return { success: false, error: 'Recording already in progress' };
  }

  if (mode === 'off') {
    return { success: false, error: 'Cannot start recording in off mode' };
  }

  if (!fs.existsSync(SWIFT_BINARY)) {
    return { success: false, error: `Swift binary not found at ${SWIFT_BINARY}` };
  }

  const dir = getRecordingDir();
  const wavPath = path.join(dir, `${sessionId}.wav`);
  const m4aPath = path.join(dir, `${sessionId}.m4a`);

  try {
    const proc = spawn(SWIFT_BINARY, ['start', '--output', wavPath], {
      stdio: ['pipe', 'pipe', 'pipe']
    });

    proc.on('error', (err) => {
      console.error('[audio-capture] Process error:', err.message);
      state.process = null;
    });

    state.mode = mode;
    state.sessionId = sessionId;
    state.wavPath = wavPath;
    state.m4aPath = m4aPath;
    state.process = proc;
    state.startedAt = Date.now();

    console.log(`[audio-capture] Recording started: mode=${mode}, session=${sessionId}`);
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

export async function stopRecording(): Promise<{ success: boolean; m4aPath?: string; duration?: number; error?: string }> {
  if (!state.process || !state.wavPath || !state.m4aPath) {
    return { success: false, error: 'No recording in progress' };
  }

  const wavPath = state.wavPath;
  const m4aPath = state.m4aPath;
  const startedAt = state.startedAt || Date.now();

  try {
    // Send stop command via the binary
    spawn(SWIFT_BINARY, ['stop'], { stdio: 'ignore' });

    // Wait for the process to exit
    await new Promise<void>((resolve) => {
      if (state.process) {
        state.process.on('exit', () => resolve());
        // Give it 3 seconds to stop gracefully
        setTimeout(() => {
          if (state.process) {
            state.process.kill('SIGTERM');
          }
          resolve();
        }, 3000);
      } else {
        resolve();
      }
    });

    const duration = Math.floor((Date.now() - startedAt) / 1000);

    // Convert WAV → M4A using macOS afconvert
    if (fs.existsSync(wavPath)) {
      try {
        execSync(`afconvert -f m4af -d aac "${wavPath}" "${m4aPath}"`, {
          timeout: 30000
        });
        // Delete the WAV after successful conversion
        fs.unlinkSync(wavPath);
        console.log(`[audio-capture] Converted and cleaned: ${m4aPath}`);
      } catch (convertErr: any) {
        console.error('[audio-capture] Conversion failed, keeping WAV:', convertErr.message);
        // If conversion fails, the WAV stays — cleanup job will handle it
      }
    }

    // Reset state
    state.mode = 'off';
    state.sessionId = null;
    state.wavPath = null;
    state.m4aPath = null;
    state.process = null;
    state.startedAt = null;

    const audioPath = fs.existsSync(m4aPath) ? m4aPath : wavPath;
    return { success: true, m4aPath: audioPath, duration };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

export function getRecordingStatus(): { recording: boolean; mode: RecordingMode; sessionId: string | null; duration: number } {
  return {
    recording: state.process !== null,
    mode: state.mode,
    sessionId: state.sessionId,
    duration: state.startedAt ? Math.floor((Date.now() - state.startedAt) / 1000) : 0
  };
}

export function setMode(mode: RecordingMode): void {
  state.mode = mode;
}

export function getSwiftBinaryPath(): string {
  return SWIFT_BINARY;
}
