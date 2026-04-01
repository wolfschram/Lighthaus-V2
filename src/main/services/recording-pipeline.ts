/**
 * Recording Pipeline
 * Orchestrates: capture → transcribe → extract → store
 * Manages sessions and the full lifecycle of a recording.
 */
import { v4 as uuidv4 } from 'uuid';
import Database from 'better-sqlite3';
import { startRecording, stopRecording, getRecordingStatus, RecordingMode } from './audio-capture';
import { transcribeAudio } from './transcription';
import { runExtractionPipeline, ExtractedItem } from './extraction';

export interface SessionResult {
  sessionId: string;
  mode: RecordingMode;
  duration: number;
  transcript: string;
  itemCount: number;
  items: ExtractedItem[];
}

/**
 * Start a new recording session.
 */
export function startSession(
  db: Database.Database,
  mode: RecordingMode
): { success: boolean; sessionId?: string; error?: string } {
  const sessionId = uuidv4();
  const now = Date.now();

  // Create session record
  db.prepare(`
    INSERT INTO sessions (id, started_at, mode)
    VALUES (?, ?, ?)
  `).run(sessionId, now, mode);

  // Start audio capture
  const result = startRecording(sessionId, mode);
  if (!result.success) {
    // Clean up the session record
    db.prepare('DELETE FROM sessions WHERE id = ?').run(sessionId);
    return { success: false, error: result.error };
  }

  return { success: true, sessionId };
}

/**
 * Stop the current recording session and run the full pipeline.
 */
export async function stopSession(
  db: Database.Database,
  apiKey: string
): Promise<{ success: boolean; result?: SessionResult; error?: string }> {
  const status = getRecordingStatus();
  if (!status.recording || !status.sessionId) {
    return { success: false, error: 'No active recording session' };
  }

  const sessionId = status.sessionId;
  const mode = status.mode;

  // Stop recording — returns M4A path
  const stopResult = await stopRecording();
  if (!stopResult.success) {
    return { success: false, error: stopResult.error };
  }

  const audioPath = stopResult.m4aPath;
  const duration = stopResult.duration || 0;

  // Update session with end time
  db.prepare(`
    UPDATE sessions SET ended_at = ? WHERE id = ?
  `).run(Date.now(), sessionId);

  // Transcribe
  let transcript = '';
  if (audioPath) {
    const transcriptionResult = await transcribeAudio(audioPath);
    if (transcriptionResult.success && transcriptionResult.transcript) {
      transcript = transcriptionResult.transcript;
    } else {
      console.error('[pipeline] Transcription failed:', transcriptionResult.error);
    }
  }

  // Save transcript to session
  db.prepare(`
    UPDATE sessions SET transcript = ? WHERE id = ?
  `).run(transcript, sessionId);

  // Extract brain items from transcript
  let itemCount = 0;
  let items: ExtractedItem[] = [];
  if (transcript.length > 10 && apiKey) {
    const extraction = await runExtractionPipeline(db, transcript, sessionId, apiKey);
    itemCount = extraction.itemCount;
    items = extraction.items;
  }

  return {
    success: true,
    result: {
      sessionId,
      mode,
      duration,
      transcript,
      itemCount,
      items
    }
  };
}

export { getRecordingStatus };
