# Lighthaus V2 — Session Handover
## Date: April 1, 2026

## SESSION SUMMARY
Full design + feature session. Major UI overhaul, multiple bug fixes, calendar rebuild.

## CURRENT STATE — WORKING
- ✅ Recording — Swift binary, M4A to ~/Lighthaus/recordings/
- ✅ Transcription — Whisper.cpp local
- ✅ Extraction — Claude API, brain items extracted after stop-session
- ✅ Google OAuth — tokens saved, Gmail + Calendar connected
- ✅ MCP server — lighthaus-v2 registered in Claude Desktop
- ✅ All nav panels route correctly
- ✅ PTT button — single toggle (fixed double-button bug)
- ✅ Overlay black bar — fixed (only creates window if overlay.html exists)
- ✅ Email panel — HTML rendering, clickable links via shell.openExternal()
- ✅ Email eager loading — pre-loaded on app start, not on tab click
- ✅ Dashboard — new 2-column layout, amber borders on all widgets
- ✅ Calendar panel — full rebuild: Month/14Day/Week/Day views, nav, meeting links
- ✅ Multi-calendar — fetchAllCalendarEvents() reads ALL Google calendars (iCloud feed included)
- ✅ Wolf & Lucy iCloud shared calendar — subscribed to wolfbroadcast via webcal feed
- ✅ Brain search — keyword split with stopword filtering, OR logic, relevance ranking
- ✅ Projects + button — wired, inline form with priority dots, saves to DB
- ✅ Active nav item — amber border highlight
- ✅ Color palette — fixed to match Digital Nocturne spec (secondary=green, tertiary=lavender, error=coral)
- ✅ Surface hierarchy — 6-level obsidian stack in tailwind.config.js
- ✅ shell.openExternal — IPC bridge added, used in email + calendar

## KNOWN REMAINING ISSUES
1. Calendar shows "No events" after Google reconnect — need to click Retry button (now present)
2. Amber borders not yet on Settings, Transcripts, Brain, Promises panels (only Dashboard + Email + Calendar)
3. Week/Day view in Calendar is read-only list — hourly timeline grid (Phase 2, see below)
4. overlay.html ERR_FILE_NOT_FOUND on startup — non-blocking, overlay just doesn't show
5. Gmail send/delete needs gmail.modify scope re-auth:
   Fix: rm ~/Library/Application\ Support/lighthaus/google-tokens.json → restart → Settings → Connect Google
6. Recording mode always starts as 'focus' regardless of Settings selection

## NEXT BUILD ITEMS — IN ORDER
1. Calendar Phase 2 — hourly timeline grid for Week + Day views (Claude Code computer-use job)
   Full spec written in previous session — see the Claude Code prompt in chat history
2. Amber borders — apply to Settings, Transcripts, Brain, Promises panels
3. Calendar create/delete events — IPC handlers needed (add-event, delete-event)
4. Brain search — upgrade from LIKE to proper FTS5 (create FTS5 virtual table, populate, re-index)
5. Speaker diarization — AssemblyAI, not wired in V2
6. People table — auto-populate from PERSON brain items
7. Recording mode selector — Settings buttons wired but don't affect capture behavior

## COMPUTER USE SETUP (NEW — April 1)
- Claude Code 2.1.89 confirmed installed
- Computer use available on this machine
- To activate: open terminal → `claude` → `/mcp` → select computer-use → grant Accessibility + Screen Recording
- Use for: visual UI testing, finding bugs Claude Code can't see from file reading alone

## KEY FILE LOCATIONS
- Project: ~/Documents/ACTIVE/lighthaus/lighthaus-v2/
- Database: ~/Lighthaus/lighthaus.db (4,924 brain items as of April 1)
- Recordings: ~/Lighthaus/recordings/
- Google tokens: ~/Library/Application Support/lighthaus/google-tokens.json
- Env: ~/Documents/ACTIVE/lighthaus/lighthaus-v2/.env
- MCP server: ~/Documents/ACTIVE/lighthaus/lighthaus-v2/mcp-server/dist/index.js
- Design spec: .stitch/DESIGN.md
- Architecture: vision/LIGHTHAUS_ARCHITECTURE_V3.0.md
- Tailwind config: tailwind.config.js (fully corrected to Digital Nocturne spec)
- Global styles: src/renderer/styles.css

## ARCHITECTURE
- App records → Whisper transcribes locally → Claude API extracts brain items
- MCP: lighthaus-brain (SQLite), archive35, buddy2110 all registered
- Google OAuth: calendarList API (all calendars), gmail.modify scope pending re-auth
- Wolf & Lucy shared: webcal iCloud feed subscribed to wolfbroadcast Google account
- NO always-on listening — PTT only

## DESIGN SYSTEM — Digital Nocturne
- Primary (blue) #82cfff — live/active/recording
- Secondary (green) #a0d57d — resolved/done/OK
- Tertiary (lavender) #dab9ff — ideas/insights/brain items
- Error (coral) #ffb4ab — overdue/danger
- Urgent amber #f59e0b — borders, active states, navigation highlight
- Surface stack: lowest #0f0e12 → low #1c1b1f → container #201f23 → high #2b292e → highest #363439
- Amber widget borders: border-2 border-urgent-amber/60 + glow shadow
- Active nav: amber border + bg + text

## IPC BRIDGE — window.lighthaus.*
- brain: search, addItem, getPromises, getProjects, addProject, getTodayBrief, getPerson, markResolved, getSessions, deleteSession, getUnextractedSessions, getAccountabilityQueue
- gmail: getMessages, getMessage, sendMessage, trashMessage, markRead
- calendar: getToday, getUpcoming, createEvent (TODO), deleteEvent (TODO)
- recording: getStatus, setMode
- auth: startGoogle
- shell: openExternal
- ingest: file, files, url, dialog, isSupported
- stats: get
