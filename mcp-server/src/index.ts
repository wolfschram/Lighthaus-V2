import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import * as fs from "fs";
import * as path from "path";
import * as https from "https";
import { homedir } from "os";
import Database from "better-sqlite3";
import * as sqliteVec from "sqlite-vec";

// ─────────────────────────────────────────────────────
// PATHS
// ─────────────────────────────────────────────────────
const LIGHTHAUS_DIR = path.join(homedir(), "Lighthaus");
const DB_PATH = path.join(LIGHTHAUS_DIR, "lighthaus.db");
const CONFIG_DIR = process.platform === "darwin"
  ? path.join(homedir(), "Library", "Application Support", "lighthaus")
  : path.join(homedir(), ".lighthaus");
const TOKENS_PATH = path.join(CONFIG_DIR, "google-tokens.json");

// ─────────────────────────────────────────────────────
// DATABASE
// ─────────────────────────────────────────────────────
function getDb(): Database.Database {
  if (!fs.existsSync(DB_PATH)) {
    throw new Error(`Lighthaus database not found at ${DB_PATH}. Start Lighthaus app first.`);
  }
  const db = new Database(DB_PATH);
  sqliteVec.load(db);
  return db;
}

// ─────────────────────────────────────────────────────
// GOOGLE API HELPER (for calendar in get_today_brief)
// ─────────────────────────────────────────────────────
interface GoogleTokens {
  access_token: string;
  refresh_token: string;
  expiry_date: number;
}

function readJsonFile<T>(filepath: string, defaultValue: T): T {
  try {
    if (fs.existsSync(filepath)) {
      return JSON.parse(fs.readFileSync(filepath, "utf8")) as T;
    }
  } catch (e) {
    console.error(`Error reading ${filepath}:`, e);
  }
  return defaultValue;
}

async function getGoogleAccessToken(): Promise<string> {
  const tokens = readJsonFile<GoogleTokens | null>(TOKENS_PATH, null);
  if (!tokens?.access_token) {
    throw new Error("Not authenticated with Google. Connect Google in Lighthaus settings first.");
  }
  return tokens.access_token;
}

async function googleApi<T>(endpoint: string): Promise<T> {
  const token = await getGoogleAccessToken();
  const url = endpoint.startsWith("http") ? endpoint : `https://www.googleapis.com${endpoint}`;

  return new Promise((resolve, reject) => {
    const urlObj = new URL(url);
    const req = https.request({
      hostname: urlObj.hostname,
      path: urlObj.pathname + urlObj.search,
      method: "GET",
      headers: { Authorization: `Bearer ${token}` }
    }, res => {
      let data = "";
      res.on("data", c => data += c);
      res.on("end", () => {
        if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
          resolve(JSON.parse(data));
        } else {
          reject(new Error(`API error ${res.statusCode}: ${data}`));
        }
      });
    });
    req.on("error", reject);
    req.end();
  });
}

async function getNextCalendarEvents(count: number): Promise<any[]> {
  try {
    const now = new Date().toISOString();
    const response = await googleApi<{ items: any[] }>(
      `/calendar/v3/calendars/primary/events?timeMin=${encodeURIComponent(now)}&singleEvents=true&orderBy=startTime&maxResults=${count}`
    );
    return (response.items || []).map(e => ({
      title: e.summary || "No Title",
      start: e.start?.dateTime || e.start?.date,
      end: e.end?.dateTime || e.end?.date,
      location: e.location
    }));
  } catch {
    return [];
  }
}

// ─────────────────────────────────────────────────────
// MCP SERVER
// ─────────────────────────────────────────────────────
const server = new McpServer({
  name: "lighthaus-v2",
  version: "2.0.0"
});

// ═══════════════════════════════════════════════════════
// TOOL 1: brain_search
// ═══════════════════════════════════════════════════════
server.tool(
  "brain_search",
  "Semantic + keyword search across all brain items. Returns top 10 matches.",
  {
    query: z.string().min(1).describe("Search query")
  },
  async ({ query }) => {
    const db = getDb();
    try {
      // Keyword search (semantic search requires embeddings — will be wired in Phase 3+)
      const results = db.prepare(`
        SELECT id, type, content, speaker, confidence, status, created_at, due_at, tags
        FROM brain_items
        WHERE content LIKE ?
        ORDER BY created_at DESC
        LIMIT 10
      `).all(`%${query}%`) as any[];

      if (results.length === 0) {
        return { content: [{ type: "text", text: `No items found matching "${query}"` }] };
      }

      return {
        content: [{ type: "text", text: JSON.stringify(results, null, 2) }]
      };
    } finally {
      db.close();
    }
  }
);

// ═══════════════════════════════════════════════════════
// TOOL 2: brain_add_item
// ═══════════════════════════════════════════════════════
server.tool(
  "brain_add_item",
  "Insert a new brain item. Returns the new item ID.",
  {
    type: z.enum(["TASK", "PROMISE", "IDEA", "MEMORY", "PERSON", "COMPANY", "INSIGHT", "QUESTION"]).describe("Item type"),
    content: z.string().min(1).describe("Item content"),
    confidence: z.number().int().min(0).max(100).default(80).describe("Confidence score 0-100"),
    speaker: z.enum(["wolf", "other"]).optional().describe("Who said it")
  },
  async ({ type, content, confidence, speaker }) => {
    const db = getDb();
    try {
      const id = crypto.randomUUID();
      const now = Date.now();

      db.prepare(`
        INSERT INTO brain_items (id, type, content, speaker, confidence, status, created_at)
        VALUES (?, ?, ?, ?, ?, 'active', ?)
      `).run(id, type, content, speaker ?? null, confidence, now);

      return {
        content: [{ type: "text", text: id }]
      };
    } finally {
      db.close();
    }
  }
);

// ═══════════════════════════════════════════════════════
// TOOL 3: get_promises
// ═══════════════════════════════════════════════════════
server.tool(
  "get_promises",
  "Get promises filtered by status. 'overdue' = active promises where due_at < now.",
  {
    status: z.enum(["active", "overdue", "resolved", "all"]).describe("Filter status")
  },
  async ({ status }) => {
    const db = getDb();
    try {
      let sql: string;
      const now = Date.now();

      switch (status) {
        case "active":
          sql = `SELECT * FROM brain_items WHERE type = 'PROMISE' AND status = 'active' ORDER BY created_at DESC`;
          break;
        case "overdue":
          sql = `SELECT * FROM brain_items WHERE type = 'PROMISE' AND status = 'active' AND due_at IS NOT NULL AND due_at < ${now} ORDER BY due_at ASC`;
          break;
        case "resolved":
          sql = `SELECT * FROM brain_items WHERE type = 'PROMISE' AND status = 'completed' ORDER BY resolved_at DESC`;
          break;
        case "all":
          sql = `SELECT * FROM brain_items WHERE type = 'PROMISE' ORDER BY created_at DESC`;
          break;
      }

      const results = db.prepare(sql).all() as any[];

      return {
        content: [{ type: "text", text: JSON.stringify(results, null, 2) }]
      };
    } finally {
      db.close();
    }
  }
);

// ═══════════════════════════════════════════════════════
// TOOL 4: get_projects
// ═══════════════════════════════════════════════════════
server.tool(
  "get_projects",
  "Get projects filtered by status.",
  {
    status: z.enum(["active", "stalled", "complete", "all"]).describe("Filter status")
  },
  async ({ status }) => {
    const db = getDb();
    try {
      let sql: string;

      if (status === "all") {
        sql = `SELECT * FROM projects ORDER BY importance DESC, last_touched DESC`;
      } else {
        sql = `SELECT * FROM projects WHERE status = '${status}' ORDER BY importance DESC, last_touched DESC`;
      }

      const results = db.prepare(sql).all() as any[];

      return {
        content: [{ type: "text", text: JSON.stringify(results, null, 2) }]
      };
    } finally {
      db.close();
    }
  }
);

// ═══════════════════════════════════════════════════════
// TOOL 5: get_today_brief
// ═══════════════════════════════════════════════════════
server.tool(
  "get_today_brief",
  "Returns: open promises, stalled projects, next 3 calendar events, top 3 ideas from last 24h.",
  {},
  async () => {
    const db = getDb();
    try {
      const now = Date.now();
      const twentyFourHoursAgo = now - (24 * 60 * 60 * 1000);

      const openPromises = db.prepare(
        `SELECT id, content, due_at, created_at FROM brain_items WHERE type = 'PROMISE' AND status = 'active' ORDER BY created_at DESC`
      ).all() as any[];

      const stalledProjects = db.prepare(
        `SELECT id, name, last_touched, importance FROM projects WHERE status = 'stalled' ORDER BY importance DESC`
      ).all() as any[];

      const recentIdeas = db.prepare(
        `SELECT id, content, created_at FROM brain_items WHERE type = 'IDEA' AND created_at > ? ORDER BY created_at DESC LIMIT 3`
      ).all(twentyFourHoursAgo) as any[];

      let calendarEvents: any[] = [];
      try {
        calendarEvents = await getNextCalendarEvents(3);
      } catch {
        // Calendar may not be configured yet
      }

      const brief = {
        open_promises: openPromises,
        stalled_projects: stalledProjects,
        next_calendar_events: calendarEvents,
        recent_ideas: recentIdeas
      };

      return {
        content: [{ type: "text", text: JSON.stringify(brief, null, 2) }]
      };
    } finally {
      db.close();
    }
  }
);

// ═══════════════════════════════════════════════════════
// TOOL 6: get_person
// ═══════════════════════════════════════════════════════
server.tool(
  "get_person",
  "Fuzzy name match against people table. Returns null if no match found.",
  {
    name: z.string().min(1).describe("Person's name to look up")
  },
  async ({ name }) => {
    const db = getDb();
    try {
      const person = db.prepare(
        `SELECT * FROM people WHERE name LIKE ? LIMIT 1`
      ).get(`%${name}%`) as any | undefined;

      if (!person) {
        return { content: [{ type: "text", text: "null" }] };
      }

      return {
        content: [{ type: "text", text: JSON.stringify(person, null, 2) }]
      };
    } finally {
      db.close();
    }
  }
);

// ═══════════════════════════════════════════════════════
// TOOL 7: mark_resolved
// ═══════════════════════════════════════════════════════
server.tool(
  "mark_resolved",
  "Sets a brain_item or accountability_log entry to resolved/completed. Returns false if id not found.",
  {
    id: z.string().describe("Item ID to mark as resolved")
  },
  async ({ id }) => {
    const db = getDb();
    try {
      const now = Date.now();

      // Try brain_items first
      const brainResult = db.prepare(
        `UPDATE brain_items SET status = 'completed', resolved_at = ? WHERE id = ? AND status != 'completed'`
      ).run(now, id);

      if (brainResult.changes > 0) {
        return { content: [{ type: "text", text: "true" }] };
      }

      // Try accountability_log
      const accountResult = db.prepare(
        `UPDATE accountability_log SET acknowledged = 1 WHERE id = ? AND acknowledged = 0`
      ).run(id);

      if (accountResult.changes > 0) {
        return { content: [{ type: "text", text: "true" }] };
      }

      return { content: [{ type: "text", text: "false" }] };
    } finally {
      db.close();
    }
  }
);

// ═══════════════════════════════════════════════════════
// TOOL 8: get_sessions
// ═══════════════════════════════════════════════════════
server.tool(
  "get_sessions",
  "Returns most recent N sessions, ordered by started_at DESC.",
  {
    limit: z.number().int().min(1).max(100).describe("Number of sessions to return")
  },
  async ({ limit }) => {
    const db = getDb();
    try {
      const sessions = db.prepare(
        `SELECT * FROM sessions ORDER BY started_at DESC LIMIT ?`
      ).all(limit) as any[];

      return {
        content: [{ type: "text", text: JSON.stringify(sessions, null, 2) }]
      };
    } finally {
      db.close();
    }
  }
);

// ═══════════════════════════════════════════════════════
// TOOL 9: get_accountability_queue
// ═══════════════════════════════════════════════════════
server.tool(
  "get_accountability_queue",
  "Returns accountability items that should fire today. Does NOT fire them.",
  {},
  async () => {
    const db = getDb();
    try {
      const now = Date.now();
      const twentyFourHoursAgo = now - (24 * 60 * 60 * 1000);
      const fortyEightHoursAgo = now - (48 * 60 * 60 * 1000);
      const queue: any[] = [];

      // PROMISE_REMINDER: active promises older than 48h, not fired in last 24h
      const overduePromises = db.prepare(`
        SELECT bi.id, bi.content, bi.created_at, bi.due_at
        FROM brain_items bi
        WHERE bi.type = 'PROMISE' AND bi.status = 'active' AND bi.created_at < ?
        AND bi.id NOT IN (
          SELECT REPLACE(al.content, 'promise:', '') FROM accountability_log al
          WHERE al.type = 'promise_reminder' AND al.fired_at > ?
        )
      `).all(fortyEightHoursAgo, twentyFourHoursAgo) as any[];

      for (const p of overduePromises) {
        const daysAgo = Math.floor((now - p.created_at) / (24 * 60 * 60 * 1000));
        queue.push({
          trigger: "PROMISE_REMINDER",
          item_id: p.id,
          message: `You promised. ${daysAgo} days ago. "${p.content.substring(0, 60)}"`,
          priority: "high"
        });
      }

      // PROJECT_DRIFT: active projects not touched in importance*2 days
      const activeProjects = db.prepare(
        `SELECT * FROM projects WHERE status = 'active'`
      ).all() as any[];

      for (const proj of activeProjects) {
        const importance = proj.importance || 3;
        const driftThreshold = importance * 2 * 24 * 60 * 60 * 1000;
        if (proj.last_touched && (now - proj.last_touched) > driftThreshold) {
          const daysStale = Math.floor((now - proj.last_touched) / (24 * 60 * 60 * 1000));
          queue.push({
            trigger: "PROJECT_DRIFT",
            item_id: proj.id,
            message: `${proj.name}. ${daysStale} days. You said it was important.`,
            priority: "medium"
          });
        }
      }

      // SPIRAL_DETECTOR: 2+ new ideas from different projects in 24h, while 3+ active projects
      const recentIdeas = db.prepare(`
        SELECT tags FROM brain_items
        WHERE type = 'IDEA' AND created_at > ?
      `).all(twentyFourHoursAgo) as any[];

      const uniqueProjectTags = new Set(recentIdeas.map(i => i.tags).filter(Boolean));
      if (uniqueProjectTags.size >= 2 && activeProjects.length >= 3) {
        queue.push({
          trigger: "SPIRAL_DETECTOR",
          message: `New idea detected. You have ${activeProjects.length} active projects. Log it or start it.`,
          priority: "low"
        });
      }

      return {
        content: [{ type: "text", text: JSON.stringify(queue, null, 2) }]
      };
    } finally {
      db.close();
    }
  }
);

// ─────────────────────────────────────────────────────
// START SERVER
// ─────────────────────────────────────────────────────
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("Lighthaus v2 MCP server running on stdio");
}

main().catch(console.error);
