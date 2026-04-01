/**
 * Shared types for Lighthaus IPC bridge.
 * Matches the exact DB schema from database.ts.
 */

export interface BrainItem {
  id: string;
  type: 'TASK' | 'PROMISE' | 'IDEA' | 'MEMORY' | 'PERSON' | 'COMPANY' | 'INSIGHT' | 'QUESTION';
  content: string;
  speaker: 'wolf' | 'other' | null;
  source_session_id: string | null;
  confidence: number;
  status: 'active' | 'archived' | 'completed' | 'snoozed';
  created_at: number;
  due_at: number | null;
  resolved_at: number | null;
  tags: string | null;
}

export interface Person {
  id: string;
  name: string;
  role: string | null;
  company: string | null;
  last_contact: number | null;
  notes: string | null;
  promise_count: number;
}

export interface Project {
  id: string;
  name: string;
  status: 'active' | 'stalled' | 'complete';
  last_touched: number | null;
  importance: number | null;
  notes: string | null;
}

export interface Session {
  id: string;
  started_at: number;
  ended_at: number | null;
  mode: 'ambient' | 'call' | 'focus';
  context: string | null;
  transcript: string | null;
  summary: string | null;
  participants: string | null;
}

export interface AccountabilityLogEntry {
  id: string;
  type: 'drift_alert' | 'promise_reminder' | 'project_nudge' | 'spiral_detector' | 'morning_brief' | 'end_of_day' | 'surprise_nudge';
  content: string;
  fired_at: number;
  acknowledged: number;
}

export interface GmailMessage {
  id: string;
  threadId: string;
  subject: string;
  from: string;
  snippet: string;
  date: string;
  unread: boolean;
}

export interface CalendarEvent {
  id: string;
  title: string;
  start: string;
  end: string;
  location: string | null;
  meetingLink: string | null;
  allDay: boolean;
  calendarId: string;
  calendarName: string | null;
}

export interface TodayBrief {
  open_promises: BrainItem[];
  stalled_projects: Project[];
  next_calendar_events: CalendarEvent[];
  recent_ideas: BrainItem[];
}

export interface AccountabilityQueueItem {
  trigger: string;
  item_id?: string;
  message: string;
  priority: 'high' | 'medium' | 'low';
}

export interface RecordingStatus {
  recording: boolean;
  mode: 'ambient' | 'call' | 'focus' | 'off';
  sessionId: string | null;
  duration: number;
}
