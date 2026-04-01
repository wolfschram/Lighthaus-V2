/**
 * Transcription Service
 * Uses Whisper.cpp (local) via direct binary execution.
 * Adapted from v1 transcription.ts — no OpenAI API calls.
 */
import { execSync } from 'child_process';
import * as path from 'path';
import * as fs from 'fs';

// Whisper.cpp paths within whisper-node package
const WHISPER_CPP_DIR = (() => {
  const devPath = path.join(__dirname, '..', '..', '..', 'node_modules', 'whisper-node', 'lib', 'whisper.cpp');
  const distPath = path.join(__dirname, '..', '..', '..', '..', 'node_modules', 'whisper-node', 'lib', 'whisper.cpp');
  const fs = require('fs');
  return fs.existsSync(path.join(devPath, 'main')) ? devPath : distPath;
})();
const WHISPER_BINARY = path.join(WHISPER_CPP_DIR, 'main');
const WHISPER_MODEL = path.join(WHISPER_CPP_DIR, 'models', 'ggml-base.en.bin');

export interface TranscriptionResult {
  success: boolean;
  transcript?: string;
  duration?: number;
  error?: string;
}

/**
 * Transcribe an audio file using local Whisper.cpp.
 * Accepts WAV or M4A — whisper.cpp handles WAV natively.
 * For M4A, we convert to WAV first using afconvert.
 */
export async function transcribeAudio(audioPath: string): Promise<TranscriptionResult> {
  if (!fs.existsSync(audioPath)) {
    return { success: false, error: `Audio file not found: ${audioPath}` };
  }

  if (!fs.existsSync(WHISPER_BINARY)) {
    return { success: false, error: `Whisper.cpp binary not found at ${WHISPER_BINARY}. Run 'make' in whisper.cpp directory.` };
  }

  if (!fs.existsSync(WHISPER_MODEL)) {
    return { success: false, error: `Whisper model not found at ${WHISPER_MODEL}. Download with: bash models/download-ggml-model.sh base.en` };
  }

  let wavPath = audioPath;
  let tempWav = false;

  try {
    // If M4A, convert to WAV first (whisper.cpp only accepts WAV)
    if (audioPath.endsWith('.m4a') || audioPath.endsWith('.aac')) {
      wavPath = audioPath.replace(/\.(m4a|aac)$/, '.tmp.wav');
      execSync(`afconvert -f WAVE -d LEI16@16000 "${audioPath}" "${wavPath}"`, {
        timeout: 60000
      });
      tempWav = true;
    }

    // Run whisper.cpp — capture stdout which contains the transcript
    const output = execSync(
      `"${WHISPER_BINARY}" -m "${WHISPER_MODEL}" -f "${wavPath}" --no-timestamps -t 4`,
      {
        cwd: WHISPER_CPP_DIR,
        timeout: 300000, // 5 minutes max
        encoding: 'utf8',
        stdio: ['pipe', 'pipe', 'pipe']
      }
    );

    // Parse the output — whisper.cpp prints transcript lines to stdout
    const transcript = output
      .split('\n')
      .filter(line => !line.startsWith('whisper_') && !line.startsWith('ggml_') && !line.startsWith('main:') && !line.startsWith('system_info:') && line.trim().length > 0)
      .map(line => line.trim())
      .join(' ')
      .trim();

    return {
      success: true,
      transcript: transcript || '',
      duration: 0
    };
  } catch (err: any) {
    return { success: false, error: `Transcription failed: ${err.message}` };
  } finally {
    // Clean up temp WAV if we created one
    if (tempWav && fs.existsSync(wavPath)) {
      fs.unlinkSync(wavPath);
    }
  }
}

export function getWhisperStatus(): { available: boolean; model: string; binary: string } {
  return {
    available: fs.existsSync(WHISPER_BINARY) && fs.existsSync(WHISPER_MODEL),
    model: WHISPER_MODEL,
    binary: WHISPER_BINARY
  };
}
