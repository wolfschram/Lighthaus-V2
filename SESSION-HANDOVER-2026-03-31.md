# Lighthaus V2 — Session Handover
## Date: March 31, 2026

## CURRENT STATE — WORKING
- ✅ Recording — Swift binary captures audio, saves M4A to ~/Lighthaus/recordings/
- ✅ Transcription — Whisper.cpp local, no API key needed
- ✅ Extraction — Claude API fires after stop-session, 5 brain items extracted so far
- ✅ Google OAuth — tokens saved, Gmail + Calendar connected
- ✅ MCP server — lighthaus-v2 registered in Claude Desktop
- ✅ Nav panels — Dashboard, Brain, Promises, Projects, Transcripts, Settings all route
- ✅ Email panel — list, read, reply, forward, delete (EmailPanel.tsx)
- ✅ Calendar panel — basic 14-day view (CalendarPanel.tsx)
- ✅ Status bar — live DB counts, recording timer
- ✅ PTT button — toggle start/stop, red when recording
- ✅ Stop recording accessible from all pages (header button)
- ✅ Delete sessions from Transcripts panel
- ✅ Pending extraction badge on transcripts

## NEXT BUILD ITEMS — IN ORDER
1. Calendar full rebuild — month/week/day views, navigation between periods, click meeting links (Zoom/Teams), event overlap detection
2. Email links clickable — open URLs in default browser via shell.openExternal()
3. Re-authenticate Google — scope needs gmail.modify (not just readonly) for send/delete to work. Delete ~/Library/Application Support/lighthaus/google-tokens.json and reconnect in Settings
4. Extraction quality check — run a real 60s recording, verify brain items are correctly typed (PROMISE, TASK, IDEA, MEMORY)
5. Speaker diarization — AssemblyAI was in V1, not wired in V2. sessions.transcript has no speaker tags yet
6. People table population — auto-populate from PERSON type brain items after extraction
7. Overlay PTT window — still throwing ERR_FILE_NOT_FOUND on startup (non-blocking)
8. Recording mode selector — Focus/Ambient/Call buttons in Settings wired but mode doesn't affect capture behavior yet
9. Design fidelity pass — colors don't match Digital Nocturne spec (see .stitch/DESIGN.md)

## KNOWN BUGS
- Gmail send/delete requires gmail.modify scope — current token only has gmail.readonly
  Fix: rm ~/Library/Application\ Support/lighthaus/google-tokens.json → restart → Settings → Connect Google
- overlay.html ERR_FILE_NOT_FOUND on startup (non-blocking, overlay just doesn't show)
- Recording mode always starts as 'focus' regardless of Settings selection

## KEY FILE LOCATIONS
- Project: ~/Documents/ACTIVE/lighthaus/lighthaus-v2/
- Database: ~/Lighthaus/lighthaus.db
- Recordings: ~/Lighthaus/recordings/
- Google tokens: ~/Library/Application Support/lighthaus/google-tokens.json
- Env: ~/Documents/ACTIVE/lighthaus/lighthaus-v2/.env
- MCP server: ~/Documents/ACTIVE/lighthaus/lighthaus-v2/mcp-server/dist/index.js
- Design spec: .stitch/DESIGN.md
- Architecture: vision/LIGHTHAUS_ARCHITECTURE_V3.0.md

## ARCHITECTURE REMINDER
- App records → Whisper transcribes locally → Claude API extracts brain items
- MCP server gives Claude Desktop/Code direct DB access via lighthaus-v2 tools
- Google OAuth tokens at ~/Library/Application Support/lighthaus/google-tokens.json
- NO always-on listening — user controls recording via PTT button

## CALENDAR SPEC (next build)
Wolf wants:
- Month/week/day view toggle
- Navigate between periods (prev/next)
- Click meeting links → shell.openExternal() opens Zoom/Teams in browser
- Event overlap detection
- See busy/free at a glance

## EMAIL SPEC (current build — needs scope fix)
- Full email read (body, not just snippet) — DONE
- Reply/Forward/Delete — DONE (needs gmail.modify scope re-auth)
- Compose new — DONE
- Click links in emails → shell.openExternal()
