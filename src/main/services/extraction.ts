/**
 * Extraction Service
 * Takes transcribed text, sends to Claude for extraction of brain items.
 * Adapted from v1 extraction.ts — writes to local SQLite instead of Supabase.
 * Uses the exact Wolf-specific extraction prompt from the spec.
 */
import Database from 'better-sqlite3';
import { v4 as uuidv4 } from 'uuid';

// The exact extraction prompt from the spec — DO NOT modify
const WOLF_EXTRACTION_PROMPT = `Wolf Schram — neurodivergent (ADHD + dyslexia), native German speaker, bilingual English/German.

Speech patterns:
- Thoughts spiral outward then circle back — follow the spiral, the conclusion comes late
- Voice-to-text user — expect run-on sentences, mid-thought corrections, restarts
- German syntax bleeds into English — verb-at-end structures, compound ideas
- Self-corrects mid-stream: "Actually no—", "Wait, what I mean is—"
- ADHD tangents often contain the most strategically valuable thinking
- Under pressure: makes promises faster than he can track them
- Gold is often buried 3 sentences deep in what sounds like a digression
- "get up" = GitHub (voice-to-text artifact)

EXTRACTION RULES:
- EXTRACT EVERYTHING — be generous with ideas, aggressive with promises
- When in doubt about whether something is a promise — capture it as PROMISE
- Confidence thresholds: PROMISE 60%+ auto, 40%+ flag | TASK 70%+ auto | IDEA 50%+ capture
- Every PROMISE must include: who it was made to (or by), and any deadline mentioned
- Flag but do not discard items that seem contradictory — Wolf often corrects himself mid-thought
- Return structured JSON only. No prose. No explanation.`;

const EXTRACTION_SYSTEM = `You are an extraction engine for a personal second brain app.
Given a transcript of speech, extract structured items.

${WOLF_EXTRACTION_PROMPT}

Return a JSON array of objects with these fields:
{
  "type": "TASK" | "PROMISE" | "IDEA" | "MEMORY" | "PERSON" | "COMPANY" | "INSIGHT" | "QUESTION",
  "content": "the extracted item text",
  "speaker": "wolf" | "other",
  "confidence": 0-100,
  "due_at": null or ISO date string if a deadline was mentioned,
  "tags": "comma,separated,tags"
}

Return ONLY the JSON array. No markdown. No explanation.`;

export interface ExtractedItem {
  type: 'TASK' | 'PROMISE' | 'IDEA' | 'MEMORY' | 'PERSON' | 'COMPANY' | 'INSIGHT' | 'QUESTION';
  content: string;
  speaker: 'wolf' | 'other';
  confidence: number;
  due_at?: string | null;
  tags?: string;
}

/**
 * Extract brain items from a transcript using Claude API.
 * This is called after transcription completes.
 */
export async function extractFromTranscript(
  transcript: string,
  apiKey: string
): Promise<ExtractedItem[]> {
  if (!transcript || transcript.trim().length < 10) {
    return [];
  }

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
        max_tokens: 4096,
        system: EXTRACTION_SYSTEM,
        messages: [{
          role: 'user',
          content: `Extract items from this transcript:\n\n${transcript}`
        }]
      })
    });

    if (!response.ok) {
      const errText = await response.text();
      console.error('[extraction] Claude API error:', response.status, errText);
      return [];
    }

    const data = await response.json() as any;
    const text = data.content?.[0]?.text || '';

    // Parse JSON response — handle potential markdown wrapping
    const jsonStr = text.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
    const items: ExtractedItem[] = JSON.parse(jsonStr);

    return items.filter(item =>
      item.type && item.content && typeof item.confidence === 'number'
    );
  } catch (err: any) {
    console.error('[extraction] Extraction failed:', err.message);
    return [];
  }
}

/**
 * Save extracted items to the local SQLite database.
 */
export function saveExtractedItems(
  db: Database.Database,
  items: ExtractedItem[],
  sessionId: string
): number {
  const stmt = db.prepare(`
    INSERT INTO brain_items (id, type, content, speaker, source_session_id, confidence, status, created_at, due_at, tags)
    VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?, ?)
  `);

  let count = 0;
  const now = Date.now();

  for (const item of items) {
    try {
      const dueAt = item.due_at ? new Date(item.due_at).getTime() : null;
      stmt.run(
        uuidv4(),
        item.type,
        item.content,
        item.speaker || 'wolf',
        sessionId,
        item.confidence,
        now,
        dueAt,
        item.tags || null
      );
      count++;
    } catch (err: any) {
      console.error(`[extraction] Failed to save item: ${err.message}`);
    }
  }

  return count;
}

/**
 * Full extraction pipeline: transcript → Claude extraction → save to DB.
 */
export async function runExtractionPipeline(
  db: Database.Database,
  transcript: string,
  sessionId: string,
  apiKey: string
): Promise<{ itemCount: number; items: ExtractedItem[] }> {
  const items = await extractFromTranscript(transcript, apiKey);
  const savedCount = saveExtractedItems(db, items, sessionId);
  console.log(`[extraction] Extracted ${items.length} items, saved ${savedCount} for session ${sessionId}`);
  return { itemCount: savedCount, items };
}
