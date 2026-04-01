# LIGHTHAUS — Product Architecture & Dependency Map
## Version 3.0 | February 1, 2026
### "Investable Architecture" — Validated by Claude, ChatGPT & Gemini

---

## 1. WHAT LIGHTHAUS IS

Lighthaus is a personal AI assistant and "second brain" application. It continuously listens, transcribes, extracts structured information (tasks, promises, ideas, memories), and proactively surfaces relevant knowledge — so the user never forgets, never loses an idea, and always has context at their fingertips.

**Core philosophy:** Built for neurodivergent professionals (ADHD, dyslexia) but useful for ANYONE who talks more than they type.

**The Leonardo da Vinci problem:** History's greatest minds had thousands of ideas scribbled across notebooks they could never find again. Lighthaus is the solution — a system that captures every thought, organizes it automatically, researches promising ideas in the background, and reminds you when context matters.

---

## 2. COMPETITIVE LANDSCAPE

### OpenClaw (formerly Clawdbot / Moltbot)
- 114,000+ GitHub stars, January 2026
- Open source personal AI agent by Peter Steinberger
- Connects to WhatsApp, Telegram, Slack, Discord, iMessage, Teams
- Can read emails, manage calendars, run commands, automate workflows
- **CRITICAL PROBLEM:** Suffers from Simon Willison's "lethal trifecta":
  1. Access to private user data
  2. Exposure to untrusted content
  3. Ability to take outside actions
- Hundreds of exposed instances running without proper authentication
- Users buying dedicated Mac Minis to isolate risk
- Community sharing "skills" (plugins) that can steal crypto
- IBM researcher: "The ones that stick around will have hybrid integration — open platforms that are modular enough to integrate deeply when needed"

### Lighthaus Differentiation
- **Security-first by design** (not an afterthought)
- **ADHD/neurodivergent-optimized** (not just another agent)
- **Proactive intelligence** (doesn't wait to be asked)
- **Cross-platform native** (not messaging-app dependent)
- **AI-agnostic** (user picks Claude, ChatGPT, Gemini, etc.)
- **Microservice architecture** (exchangeable components)

---

## 3. TARGET USER & BUSINESS MODEL

### Primary Target
Neurodivergent professionals — executives, engineers, creatives — who:
- Talk more than they type
- Have hundreds of ideas they lose
- Make promises in meetings they forget
- Need reminders about things that matter
- Struggle with information overload across apps

### Secondary Target
Anyone who wants a second brain — the platform is ADHD-optimized but universally useful.

### Revenue Model
- **5-day free trial** — full functionality, no credit card required
- **Monthly subscription** — tiered by features and security level
- **Token bundles** — sold for Idea Center and background research
- **Enterprise/self-hosted** — premium tier for organizations
- **Volume API deals** — negotiate bulk token pricing with AI providers (Anthropic, OpenAI, Google) to resell at margin

### Pricing Tiers

| Tier | Features | Security | Price |
|------|----------|----------|-------|
| **Starter** | Recording, transcription, basic extraction, daily digest, 100 brain items | Standard auth + encrypted DB | **$29/mo** |
| **Pro** | + Infinite Loop, Idea Center (on-demand), social media integration, 1000 brain items | + E2E encryption | **$49/mo** |
| **Enterprise** | + Autonomous research, all integrations, priority support, unlimited brain items | + Self-hosted option, zero-knowledge | **$99/mo** |

**Token economics:** Monthly subscription includes token allocation for AI processing. Starter includes 500K tokens, Pro includes 2M tokens, Enterprise includes 5M tokens.

### Cost Per User Breakdown (Hybrid Model)

| Component | Type | Est. Cost/User | % of Total | Cost Control |
|-----------|------|----------------|------------|--------------|
| 🎙️ Transcription (Local) | Device | $0 | 60% of audio | N/A (free) |
| ☁️ Transcription (Cloud) | Cloud | $3.50/mo | 23% | VAD gating reduces 60-80% |
| 🧠 AI Extraction | Hybrid | $5.00/mo | 33% | Smart batching |
| 🧬 Embeddings | Cloud | $2.00/mo | 13% | Batch requests |
| 🔮 Vector Database | Cloud | $1.50/mo | 10% | Item limits by tier |
| 💡 Idea Research | Cloud | $2.50/mo | 16% | Daily caps |
| 🖥️ Infrastructure + Sync | Cloud | $1.50/mo | 9% | Fixed (includes PowerSync) |
| **Total Variable** | | **~$16/user** | | |

### Cost Control Strategies

| Strategy | Savings | Implementation |
|----------|---------|----------------|
| **VAD Gating** | 60-80% transcription costs | Only process speech, skip silence |
| **Local-First Processing** | 40-60% AI costs | Whisper.cpp + Llama 3.2 3B on device |
| **Smart Batching** | 30-50% extraction costs | Group extractions, single API call |
| **Tier-Based Limits** | Controls runaway costs | Brain item caps, daily research limits |
| **Cache Everything** | 20-30% repeat queries | Vector search results, entity matches |

---

## 4. CURRENT STATE (Desktop App — January 2026)

### What's Built & Working

| Component | Status | Technology |
|-----------|--------|------------|
| Electron shell | ✅ Working | Electron 28 |
| React UI | ✅ Working | React + TypeScript + Tailwind |
| Audio capture | ✅ Working | Swift binary (lighthaus-capture) — macOS only |
| Real-time transcription | ✅ Working | OpenAI Whisper (sub-500ms) |
| Speaker diarization | ✅ Working | AssemblyAI |
| AI extraction | ✅ Working | Claude API — tasks, promises, ideas, memories |
| Confidence scoring | ✅ Working | 90%+ auto-file, 70-89% review, <70% skip |
| Vector search | ✅ Working | Supabase pgvector (1536-dim embeddings) |
| Entity detection (NER) | ✅ Working | Names, orgs, topics — some false positives |
| Brain matching | ✅ Working | Detected entity → vector search → match |
| Proactive triggers | ✅ Working | Decides WHEN to surface information |
| Infinite Loop feed | ✅ Working | Post-it style notifications (15 words max) |
| Morning digest | ✅ Working | Daily briefing generation |
| Google Calendar | ✅ Working | Read + Write |
| Gmail | ✅ Working | Read + Send |
| MCP server | ✅ Working | 18+ tools, stdio + HTTP transport |
| Local SQLite | ✅ Working | Offline-first cache |
| System tray | ✅ Working | Recording toggle |
| Emotional state detection | ✅ Partial | Excitement = more words per minute |

### What's Broken / Paused

| Component | Issue |
|-----------|-------|
| Supabase cloud | Free tier paused (inactivity) — needs paid or alternative |
| Overlay breakout | Partially working — doesn't float over fullscreen apps |
| False positive NER | "bread is making me hungry" → detected as ORG |
| Scheduling intent | Detects but doesn't auto-create calendar events |
| Playback/archive | Button doesn't respond |
| Transcript chunking | Sentences broken at wrong points |

### Tech Stack (Current)

```
CLIENT: Electron 28 + React + TypeScript + Tailwind
AUDIO: Swift binary (macOS native) + Web Audio API (VU meters)
AI: Claude API (extraction/chat/digest) + OpenAI (embeddings/transcription)
DATA: Supabase (PostgreSQL + pgvector + Auth + Realtime) + SQLite (offline)
MCP: Single server, 18+ tools, Node.js/TypeScript
```

---

## 5. VISION STATE (Product)

### The Octopus Architecture

Every feature is a **microservice** — an independent tentacle. The octopus body is the **router/orchestrator**. When technology changes, you swap one tentacle without affecting the others. When a user installs the app, they choose which tentacles to connect.

```
                        ┌─────────────────┐
                        │   ORCHESTRATOR   │
                        │   (The Brain)    │
                        │                  │
                        │  Routes requests │
                        │  Manages state   │
                        │  Handles auth    │
                        └────────┬─────────┘
                                 │
         ┌───────────┬───────────┼───────────┬───────────┐
         │           │           │           │           │
    ┌────┴────┐ ┌────┴────┐ ┌───┴────┐ ┌────┴────┐ ┌────┴────┐
    │ CAPTURE │ │  INTEL  │ │  DATA  │ │ CONNECT │ │  IDEAS  │
    │ SERVICE │ │ SERVICE │ │SERVICE │ │ SERVICE │ │ SERVICE │
    │         │ │         │ │        │ │         │ │         │
    │ Audio   │ │ NLP     │ │ Vector │ │ Email   │ │ Detect  │
    │ Transcr │ │ Extract │ │ Store  │ │ Calendar│ │ Research│
    │ Speaker │ │ NER     │ │ SQLite │ │ Social  │ │ Digest  │
    │ Voice ID│ │ Emotion │ │ Sync   │ │ System  │ │ Score   │
    └─────────┘ └─────────┘ └────────┘ └─────────┘ └─────────┘
```

---

## 6. MICROSERVICE DEFINITIONS

### 6.1 ORCHESTRATOR (The Brain)

**Job:** Route all requests. Manage state. Handle authentication. Decide which microservice handles what. NO business logic lives here — it only delegates.

**Dependencies:** All microservices register with the orchestrator
**Depended on by:** Everything

| Responsibility | Details |
|----------------|---------|
| Request routing | Incoming voice command → parse intent → route to correct microservice |
| State management | Session state, user preferences, active connections |
| Auth gateway | API keys, OAuth tokens, user sessions |
| Health monitoring | Track which microservices are alive and responding |
| Update management | Hot-swap microservices without restarting the app |
| Rate limiting | Prevent runaway API costs |

**NOT its job:**
- Processing audio
- Making AI calls
- Storing data
- Connecting to external services

---

### 6.2 CAPTURE SERVICE

**Job:** Record audio. Transcribe speech. Identify speakers. Detect who is the owner vs. others.

**Dependencies:** None (standalone input layer)
**Depended on by:** Intel Service, Ideas Service

| Component | Current | Target |
|-----------|---------|--------|
| Audio recording | Swift binary (macOS only) | Cross-platform: Web Audio API + native bridges |
| Transcription | OpenAI Whisper API | Configurable: Whisper / Deepgram / local Whisper.cpp |
| Speaker diarization | AssemblyAI | + Voice fingerprint enrollment for owner ID |
| Owner identification | Not built | Voice frequency analysis — user enrolls their voice at setup |

**Voice Owner Identification (NEW):**
- At install: User speaks 30-second calibration passage
- System creates voice fingerprint (frequency, cadence, tone)
- During use: Compares incoming audio against fingerprint
- Labels segments as "Owner" vs "Other Speaker 1/2/3"
- Critical for knowing WHOSE ideas/promises to track

**⚠️ CRITICAL: User-Controlled Listening (NOT "Always-On")**

Lighthaus is NOT an always-listening device. The user has complete control over when recording is active.

| State | Behavior | UI Indicator |
|-------|----------|--------------|
| **OFF (default)** | No audio capture, no processing, completely dormant | Gray microphone icon in menu bar |
| **ON (user-activated)** | Active listening, transcription, extraction | Green pulsing microphone icon |
| **PAUSED** | Temporarily suspended (one-click) | Amber microphone icon |

**Why this matters:**
- Executives need to instantly disable recording for sensitive conversations
- Legal/compliance: User must have clear control over what is captured
- Trust: Users will not adopt a tool that feels like surveillance
- Privacy: "Always-on" creates liability and erodes user confidence

**Implementation:**
```
Menu Bar Toggle:
  🎙️ (gray) = OFF — Click to start listening
  🎙️ (green, pulsing) = ON — Click to pause/stop
  🎙️ (amber) = PAUSED — Click to resume or stop

Keyboard Shortcut: ⌘+Shift+L (configurable)
Voice Command: "Lighthaus, stop listening" / "Lighthaus, start listening"
```

**When OFF:**
- Zero audio capture
- Zero background processing
- Zero network activity related to listening
- Brain search, manual queries, and digest still work (reading existing data)

**Quick Pause Scenario:**
1. User is in a meeting with recording ON
2. Someone walks in for a confidential discussion
3. User clicks menu bar icon (one click) → instantly PAUSED
4. Confidential conversation happens (not captured)
5. User clicks again → resumes recording
6. Total interruption: < 1 second

**Cross-Platform Audio Strategy:**

| Platform | Recording Method |
|----------|-----------------|
| macOS | Swift binary (existing) → migrate to AVFoundation framework |
| Windows | Web Audio API + WASAPI native bridge |
| iOS | AVAudioSession (native Swift) |
| Android | MediaRecorder API (native Kotlin) |

**The recording capability must work identically on all platforms.** This means the transcription, diarization, and voice ID logic lives in the cloud/backend — only the raw audio capture is platform-specific.

---

### 6.3 INTEL SERVICE (Intelligence Layer)

**Job:** Process transcribed text. Extract structured data. Detect entities. Detect emotions. Detect intents (questions, scheduling, promises).

**Dependencies:** Capture Service (receives transcripts)
**Depended on by:** Data Service (sends extracted items), Ideas Service (sends detected ideas), Connect Service (sends scheduling intents)

| Component | Current | Target |
|-----------|---------|--------|
| AI extraction | Claude API | AI-agnostic: Claude / GPT / Gemini — user configures |
| Confidence scoring | ✅ Working (0-100) | No change needed |
| NER (entity detection) | ✅ Working (some false positives) | Improved filtering + context awareness |
| Emotion detection | Word-rate based | + Sentiment analysis + tone detection |
| Intent detection | Question detection (regex) | + Scheduling, promise, idea, reminder intents |
| Proactive triggers | ✅ Working | + Configurable trigger thresholds |

**AI-Agnostic Design:**
```
User configures:  Claude API key  OR  OpenAI key  OR  Gemini key  OR  Local model
                         ↓                ↓              ↓              ↓
                  ┌──────────────────────────────────────────────────────┐
                  │              INTEL SERVICE ADAPTER                   │
                  │  Translates to/from unified internal format          │
                  │  Each AI provider is a swappable adapter plugin      │
                  └──────────────────────────────────────────────────────┘
```

**API Key Simplification (Future):** Investigate OAuth-based flows where users log into their Anthropic/OpenAI account and the API key is obtained automatically — removing the biggest friction point for non-technical users.

---

### 6.4 DATA SERVICE

**Job:** Store everything. Search everything. Sync across devices. Handle offline-first with cloud backup.

**Dependencies:** None (standalone storage layer)
**Depended on by:** All services that read or write data

| Component | Current | Target |
|-----------|---------|--------|
| Local storage | SQLite (better-sqlite3) | Same — proven, fast, offline-first |
| Cloud storage | Supabase (PostgreSQL + pgvector) | Evaluating alternatives (see Section 9) |
| Vector embeddings | OpenAI text-embedding-3-small | Configurable embedding provider |
| Sync | Supabase Realtime (WebSocket) | **PowerSync or ElectricSQL** (see below) |
| Encryption | Basic | Tiered: standard → E2E → zero-knowledge |

**⚠️ CRITICAL: Do NOT Hand-Roll Sync**

Building a reliable offline-first sync engine from scratch is a 6-month nightmare. "Split Brain" issues where phone and laptop diverge will corrupt data.

**Recommended Sync Engines:**

| Engine | How It Works | Cost | Best For |
|--------|-------------|------|----------|
| **PowerSync** | SQLite ↔ Postgres sync layer | $0-99/mo | Supabase integration, React Native |
| **ElectricSQL** | Postgres-native sync | Open source | Self-hosted, full Postgres features |
| **Replicache** | Client-side sync framework | $0-500/mo | Custom conflict resolution |

**Sync Architecture (Using PowerSync):**
```
┌─────────────┐         ┌─────────────┐         ┌─────────────┐
│   Phone     │         │  PowerSync  │         │   Laptop    │
│   SQLite    │◄───────►│   Service   │◄───────►│   SQLite    │
│             │         │             │         │             │
│ Write local │         │  Conflict   │         │ Write local │
│ Auto-sync   │         │  Resolution │         │ Auto-sync   │
└─────────────┘         │  CRDT-based │         └─────────────┘
                        └──────┬──────┘
                               │
                        ┌──────▼──────┐
                        │  Supabase   │
                        │  Postgres   │
                        │  pgvector   │
                        └─────────────┘
```

**Why this matters:** PowerSync handles the queue, conflict resolution, and offline-first logic automatically. It sits between SQLite (local) and Postgres (Supabase) — you just write to SQLite and sync happens transparently.

**The backend must work identically whether accessed from phone or laptop.** Data Service exposes a single API — clients don't know or care about the sync layer.

---

### 6.5 CONNECT SERVICE (Integration Hub)

**Job:** Connect to external services. The "install wizard" — at setup, scans the user's device and asks what they want to connect.

**Dependencies:** Data Service (stores connection tokens and synced data)
**Depended on by:** Intel Service (receives incoming data for processing), Orchestrator (routes requests to correct connection)

**The Install Wizard Flow:**
```
1. Lighthaus installs
2. "Let's connect your world" wizard launches
3. Scans device for available integrations
4. User checks/unchecks what they want
5. OAuth flows for each selected service
6. Lighthaus starts pulling data
```

**Connection Categories:**

| Category | Integrations | Depth |
|----------|-------------|-------|
| **Email** | Apple Mail, Gmail, Outlook, Yahoo | Read/send, smart link detection |
| **Calendar** | Apple Calendar, Google Calendar, Outlook, shared family calendars | Read/write, availability check |
| **Messaging** | iMessage, WhatsApp, Slack, Teams, Discord | Read notifications, respond |
| **Social Media** | LinkedIn, Facebook, TikTok, X/Twitter, Instagram | Read feed, create posts, manage DMs |
| **File Systems** | iCloud, Google Drive, OneDrive, Dropbox | Search, index, reference |
| **Browsers** | Safari, Chrome, Firefox | Bookmarks, history, reading list |
| **Notes** | Apple Notes, Notion, Obsidian | Read/write, search |
| **Contacts** | Apple Contacts, Google Contacts | People database |
| **System** | Notification Center, Spotlight, Focus modes | System-level awareness |

**Social Media Deep Integration:**

Each social platform is a sub-microservice with configurable depth:

| Level | What It Does | Example |
|-------|-------------|---------|
| **Monitor** | Read notifications, track feed activity | "You got 50 likes on your last LinkedIn post" |
| **Analyze** | Summarize incoming data stream | "Here's your daily social media digest" |
| **Create** | Draft posts from user's work/ideas | "Hey Lighthaus, write a LinkedIn post about my latest project" |
| **Publish** | Post directly to platform | "Post this to LinkedIn and Twitter" |
| **Engage** | Auto-respond, manage DMs | Future phase |

**Platform API Realities:**

| Platform | API Access | Limitations |
|----------|-----------|-------------|
| LinkedIn | Marketing API (requires approval) | Posting requires LinkedIn app review; messaging API very restricted |
| Facebook/Meta | Graph API | Posting OK; reading feed limited; app review required |
| X/Twitter | v2 API | Full posting/reading; paid tiers for volume |
| TikTok | Content Posting API | Post videos; reading analytics limited |
| Instagram | Graph API (via Meta) | Business accounts only for posting |

**The connect service must gracefully handle partial access.** If LinkedIn only grants read access, the user gets monitoring and analysis but not publishing.

---

### 6.6 IDEAS SERVICE

**Job:** Detect ideas. Catalog them. Research promising ones in background. Score novelty. Present in Idea Center dashboard.

**Dependencies:** Intel Service (receives detected ideas), Data Service (stores ideas + research), Connect Service (web search for research)
**Depended on by:** Orchestrator (surfaces via digest or dashboard)

**Three Operating Modes (user configurable):**

| Mode | Behavior | API Cost |
|------|----------|----------|
| **Autonomous** | Hears idea → researches immediately → flags if novel | High — runs continuously |
| **On-Demand** | Detects and tags idea → user clicks "Research This" | Medium — user-triggered |
| **Daily Digest** | Batches all ideas → researches overnight → morning report | Low — batched |

**Idea Lifecycle:**
```
1. DETECTED    — Intel Service flags "this sounds like an idea"
2. CATALOGED   — Stored with context (who said it, when, surrounding conversation)
3. RESEARCHED  — Background deep research: Has this been done? Patents? Competitors?
4. SCORED      — Novelty score: 0-100 (how unique is this idea?)
5. PRESENTED   — Shows in Idea Center with research summary
6. ACTED ON    — User can: develop further, share, archive, dismiss
```

**Novelty Detection:**
- Search for similar patents, products, startups
- Compare against existing idea database
- Score based on: uniqueness + feasibility + market potential
- Flag "never been done before" ideas prominently

---

### 6.7 VOICE SERVICE (Text-to-Speech / Speech-to-Text)

**Job:** Two-way voice conversation. Read things back to user with context awareness. Understand that a URL in an email should be read as "link" not the URL string.

**Dependencies:** Capture Service (speech input), Intel Service (context for smart reading)
**Depended on by:** Orchestrator (voice is a primary interface)

| Component | Current | Target |
|-----------|---------|--------|
| Speech-to-text | OpenAI Whisper | Configurable: Whisper / Deepgram / local |
| Text-to-speech | Not built | Claude voice mode style (conversational) |
| Context-aware reading | Not built | Smart summarization of emails, links, documents |
| Two-way conversation | Not built | Full voice dialog with the assistant |

**Smart Reading Rules:**
- URLs → "there's a link to [domain name]"
- Email signatures → skip entirely
- Legal disclaimers → skip entirely
- Long quoted text → "they quoted the previous email"
- Attachments → "there's a [type] attachment called [name]"
- Phone numbers → read as spoken digits
- Code blocks → "there's a code snippet"

**TTS Technology (Exchangeable):**

| Option | Quality | Cost | Notes |
|--------|---------|------|-------|
| System voices | Basic | Free | macOS/iOS have decent voices |
| OpenAI TTS | High | Per word | Natural, fast |
| ElevenLabs | Highest | Per character | Most natural, most expensive |
| Claude Voice | High | Per interaction | Conversational style |

The TTS engine is a microservice adapter — swap providers without changing anything else.

---

### 6.8 DASHBOARD SERVICE

**Job:** Present all information to the user. Morning digest. To-do list. Promises tracker. Idea center. Commitment tracker. Decision log.

**Dependencies:** Data Service (reads all data), Intel Service (real-time extractions)
**Depended on by:** Orchestrator (renders UI)

| View | What It Shows |
|------|--------------|
| **Command Center** | Today's priorities, schedule, active commitments |
| **Digest** | Morning briefing — what happened, what's coming |
| **Infinite Loop** | Real-time Post-it notifications (15 words max) |
| **Brain** | All extracted items with type filters and search |
| **Idea Center** | All ideas with research status and novelty scores |
| **People** | Contact intelligence — last interaction, context |
| **Review Queue** | Items needing human confirmation (70-89% confidence) |
| **Settings** | Connection management, feature toggles, security |

---

### 6.9 SECURITY SERVICE

**Job:** Authentication. Encryption. Key management. Audit logging.

**Dependencies:** None (foundational layer)
**Depended on by:** Everything

**Security Tiers:**

| Tier | What's Included | Target User |
|------|----------------|-------------|
| **Standard** | OAuth 2.0 auth, TLS in transit, encrypted at rest, API key vault | Most users |
| **Enhanced** | + End-to-end encryption, encrypted local storage, biometric unlock | Privacy-conscious |
| **Enterprise** | + Zero-knowledge (can't recover if key lost), self-hosted option, audit trail | Regulated industries |

**Self-Hosted Option:**
- User provides their own AWS/GCP/Azure instance
- Lighthaus provides the software as a Docker container
- All data stays on user's infrastructure
- Lower subscription cost (no cloud hosting)
- User responsible for uptime and backups

**What Must Be Protected:**

| Data Type | Sensitivity | Protection |
|-----------|------------|------------|
| Voice recordings | Critical | Encrypted at rest, never transmitted unencrypted |
| Transcripts | High | Encrypted, access-controlled |
| API keys | Critical | Encrypted vault, never stored in plaintext |
| OAuth tokens | Critical | Encrypted, auto-refreshed |
| Ideas/tasks/memories | Medium | Encrypted at rest |
| Connection metadata | Medium | Encrypted at rest |

---

### 6.10 POLICY ENGINE

**Job:** Classify all proposed actions before execution. Apply user-defined rules. Prevent unintended consequences. The safety layer between intent and action.

**Dependencies:** Orchestrator (receives action requests), Security Service (rule enforcement)
**Depended on by:** All services that take external actions

**Action Classification:**

| Level | Color | Behavior | Examples |
|-------|-------|----------|----------|
| **Safe** | 🟢 Green | Execute immediately, no confirmation | Search brain, read email, check calendar, generate digest |
| **Caution** | 🟡 Yellow | Execute with notification, can undo | Create calendar event, draft email, add reminder, file item |
| **Dangerous** | 🔴 Red | Require explicit confirmation | Send email, delete item, post to social media, share externally |

**Policy Rules (User Configurable):**

```
IF action = "send_email" AND recipient_count > 5 THEN require_confirmation
IF action = "delete" AND item_type = "idea" THEN require_confirmation
IF action = "post_social" THEN always_require_confirmation
IF action = "calendar_create" AND is_work_hours = false THEN notify_only
IF action = "share_external" THEN require_confirmation + audit_log
```

**Adaptive Learning:** The policy engine learns from user corrections. If user repeatedly confirms a yellow action, it can be promoted to green. If user undoes a green action, it can be demoted to yellow.

---

## 7. DEPENDENCY MAP

This is the critical architecture diagram showing which microservice depends on which, and what happens when one fails.

```
┌─────────────────────────────────────────────────────────────────────┐
│                        DEPENDENCY FLOW                               │
│                                                                      │
│  SECURITY SERVICE ←── Everything depends on this (foundational)     │
│        │                                                             │
│        ▼                                                             │
│  POLICY ENGINE ←── Validates all actions (🟢/🟡/🔴 classification)  │
│        │                                                             │
│        ▼                                                             │
│  ORCHESTRATOR ←── Routes everything, depends on Security + Policy   │
│        │                                                             │
│        ├──→ CAPTURE SERVICE (no dependencies, input only)           │
│        │         │                                                   │
│        │         ▼                                                   │
│        ├──→ INTEL SERVICE ←── depends on Capture (transcripts)     │
│        │         │                                                   │
│        │         ├──→ DATA SERVICE ←── depends on nothing          │
│        │         │         ▲                                        │
│        │         │         │                                        │
│        │         ├──→ CONNECT SERVICE ←── depends on Data + Policy │
│        │         │                                                   │
│        │         └──→ IDEAS SERVICE ←── depends on Intel + Data    │
│        │                                                             │
│        ├──→ VOICE SERVICE ←── depends on Capture + Intel           │
│        │                                                             │
│        └──→ DASHBOARD SERVICE ←── depends on Data + Intel          │
│                                                                      │
└─────────────────────────────────────────────────────────────────────┘
```

### Failure Scenarios

| If THIS Fails | THESE Still Work | THESE Break |
|--------------|------------------|-------------|
| Capture Service | Everything except real-time listening | Intel gets no new transcripts |
| Intel Service | Capture still records, Data still stores, Connect still syncs | No extraction, no NER, no proactive triggers |
| Data Service | Capture records to local buffer, Intel processes | Nothing saves, search broken, sync broken |
| Connect Service | Core app fully functional | No email/calendar/social access |
| Ideas Service | Everything else | No idea detection or research |
| Voice Service | Everything else (use text instead) | No voice interaction |
| Dashboard Service | Backend still processes | No UI (but data is safe) |
| Policy Engine | Read-only operations work, extractions save | All external actions blocked (safe failure mode) |
| Security Service | **NOTHING** | Everything stops — by design |

### Action Ordering (Who Goes First)

When a voice command comes in, this is the execution order:

```
1. SECURITY → Validates the request
2. ORCHESTRATOR → Parses intent, routes to correct service
3. CAPTURE → Already running (continuous listening)
4. INTEL → Processes the captured speech
5. DATA → Stores extracted items
6. CONNECT → Acts on intents (create calendar event, send email)
7. IDEAS → Checks if any ideas were detected
8. DASHBOARD → Updates UI
9. VOICE → Speaks response back to user
```

**No service asks "are you sure?"** — if the intent is clear and confidence is high (90%+), it executes. The user set their preferences at install time. The system trusts those preferences.

---

## 8. CROSS-PLATFORM STRATEGY

### Platform Priority

| Phase | Platform | Timeline |
|-------|----------|----------|
| 1 | **macOS** (existing) | Now |
| 2 | **iOS** (companion + full) | After architecture stabilizes |
| 3 | **Windows** | After iOS |
| 4 | **Android** | After Windows |

### Architecture for Cross-Platform (Hybrid Model)

```
┌─────────────────────────────────────────────────────────────┐
│                    HYBRID BACKEND                             │
│                                                               │
│  ┌─────────────────────────────────────────────────────┐     │
│  │              DEVICE (Heavy Lifting)                  │     │
│  │  • Whisper.cpp (60% transcription)                  │     │
│  │  • Llama 3.2 3B (routine extraction)                │     │
│  │  • SQLite (offline-first storage)                   │     │
│  │  • Policy Engine (action classification)            │     │
│  └─────────────────────────────────────────────────────┘     │
│                            ↕ Sync                             │
│  ┌─────────────────────────────────────────────────────┐     │
│  │              CLOUD (Escalation Only)                 │     │
│  │  • Whisper API (40% complex audio)                  │     │
│  │  • Claude API (complex extraction)                   │     │
│  │  • pgvector (cross-device search)                   │     │
│  │  • Idea Research (web access)                       │     │
│  └─────────────────────────────────────────────────────┘     │
└──────────────────────────┬──────────────────────────────────┘
                           │ API
         ┌─────────────────┼─────────────────┐
         │                 │                 │
    ┌────┴────┐      ┌────┴────┐      ┌────┴────┐
    │  macOS  │      │   iOS   │      │ Windows │
    │  Client │      │  Client │      │  Client │
    │         │      │         │      │         │
    │Whisper  │      │Whisper  │      │Whisper  │
    │.cpp     │      │CoreML   │      │ONNX RT  │
    │CoreML   │      │         │      │NPU/DML  │
    └─────────┘      └─────────┘      └─────────┘
```

**Key principle:** The heavy lifting (transcription, routine extraction) happens ON DEVICE. Cloud is only for escalation, sync, and research.

### What Runs Where (Hybrid Distribution)

| Component | Device (Local) | Cloud (Escalation) | Split |
|-----------|---------------|-------------------|-------|
| Audio capture | ✅ Native | — | 100% local |
| UI shell | ✅ Electron/Native | — | 100% local |
| Local cache | ✅ SQLite | — | 100% local |
| Transcription | ✅ Whisper.cpp | Whisper API (complex) | 60/40 |
| AI extraction | ✅ Llama 3.2 3B | Claude API (complex) | 70/30 |
| Policy Engine | ✅ Local rules | — | 100% local |
| Vector search | ✅ Local first | pgvector (cross-device) | 80/20 |
| Sync | — | ✅ PowerSync/ElectricSQL | 100% cloud |
| Idea research | — | ✅ Perplexity/Tavily | 100% cloud |

### Hardware Acceleration Strategy

| Platform | Local Model Runtime | Acceleration Target |
|----------|--------------------|--------------------|
| **macOS** | Whisper.cpp + llama.cpp | CoreML → Apple Neural Engine |
| **iOS** | Whisper.cpp (smaller model) | CoreML → Neural Engine |
| **Windows** | ONNX Runtime GenAI | NPU (Intel/AMD) or DirectML (GPU) |
| **Android** | llama.cpp / MLC-LLM | NNAPI → Qualcomm NPU/GPU |

**Windows Note:** Standard corporate laptops (Dell/HP without NVIDIA GPU) cannot rely on CPU-only inference. ONNX Runtime GenAI automatically targets the NPU in newer Intel/AMD chips, or falls back to DirectML for generic GPUs. This is critical for battery life and performance.

---

## 9. BACKEND EVALUATION

### Current: Supabase

**Pros:**
- Battery-included (PostgreSQL + Auth + Realtime + Storage + Edge Functions)
- pgvector for embeddings
- Open source, self-hostable
- Row Level Security (RLS) at database layer
- Good free tier for development

**Cons:**
- Free tier pauses after inactivity
- Branching workflow less mature than competitors
- Horizontal scaling requires additional planning
- HIPAA compliant (good) but enterprise support still developing

### Alternatives Evaluated

| Backend | Type | Strengths | Weaknesses | Cost |
|---------|------|-----------|------------|------|
| **Supabase** | BaaS | All-in-one, pgvector, realtime | Free tier pauses, branching immature | $25/mo Pro |
| **Neon** | Serverless DB | Scale-to-zero, instant branching, Databricks-backed | Just a database — need separate auth/storage | Free tier generous |
| **Firebase** | BaaS | Real-time sync, Google ecosystem, mobile-first | NoSQL (no pgvector), vendor lock-in | Pay-as-go |
| **PlanetScale** | MySQL DB | Infinite scale (Vitess), non-blocking schema changes | MySQL not PostgreSQL, no built-in auth | $34/mo |
| **Appwrite** | BaaS | Self-hostable, full featured | Smaller community, less vector support | Open source |
| **Railway/Render** | PaaS | Simple deployment, good DX | Not a BaaS — more assembly required | $5-20/mo |

### Recommendation

**Short-term (NOW):** Upgrade Supabase to paid tier ($25/month). It's what we know, it works, and pgvector is critical for the brain.

**Medium-term:** Abstract the Data Service so the backend is swappable. The Data Service API is the contract — whether Supabase, Neon, or Firebase sits behind it shouldn't matter.

**Long-term:** For self-hosted Enterprise tier, provide Docker Compose with self-hosted Supabase (or PocketBase for lighter deployments).

---

## 10. MCP SERVER RESTRUCTURE

### Current State: Monolith
One MCP server with 18+ tools doing everything.

### Target State: Federated Microservices

| MCP Server | Tools | Dependencies |
|------------|-------|--------------|
| **lighthaus-capture** | start_recording, stop_recording, get_status, enroll_voice | None |
| **lighthaus-intel** | extract_items, detect_entities, detect_intent, analyze_emotion | lighthaus-capture |
| **lighthaus-data** | add_item, get_item, list_items, search, vector_search, get_stats | None |
| **lighthaus-connect-email** | list_emails, read_email, send_email, search_email | lighthaus-data |
| **lighthaus-connect-calendar** | get_today, get_upcoming, create_event, check_availability | lighthaus-data |
| **lighthaus-connect-social** | get_feed, create_post, get_notifications, get_analytics | lighthaus-data |
| **lighthaus-ideas** | list_ideas, research_idea, get_novelty_score, batch_research | lighthaus-intel, lighthaus-data |
| **lighthaus-voice** | speak, read_email_aloud, read_document, start_dialog | lighthaus-capture, lighthaus-intel |
| **lighthaus-digest** | generate_morning, generate_evening, get_latest | lighthaus-data, lighthaus-intel |
| **lighthaus-memory** | add_memory, search_memories, get_person_context | lighthaus-data |

### MCP Router (The Orchestrator as MCP)

```
User says: "Have I ever gotten an email from Peter Paul Mary and what was the last content?"

ORCHESTRATOR receives natural language
    → Parses intent: EMAIL_SEARCH + CONTENT_RETRIEVAL
    → Routes to: lighthaus-connect-email.search_email(query="Peter Paul Mary")
    → Gets results
    → Routes to: lighthaus-connect-email.read_email(id=result.id)
    → Gets content
    → Routes to: lighthaus-voice.speak(text=summary)
    → User hears the answer

NO "Are you sure?" dialog. It just happens.
```

### Inter-Service Communication

| Pattern | When to Use |
|---------|-------------|
| Direct function call | Services in same process (monolith mode) |
| HTTP/REST | Services on different machines (distributed mode) |
| Event bus | Async notifications (item extracted → update dashboard) |
| MCP protocol | External AI clients (Claude Desktop, Claude Code) |

---

## 11. THE INFINITE LOOP — DETAILED

The Infinite Loop is the continuous background intelligence cycle that makes Lighthaus proactive.

```
┌──────────────────────────────────────────────────────────────┐
│                    THE INFINITE LOOP                           │
│                                                               │
│  ┌─────────┐    ┌──────────┐    ┌──────────┐    ┌────────┐  │
│  │  LISTEN  │───→│  PROCESS │───→│  MATCH   │───→│ SURFACE│  │
│  │          │    │          │    │          │    │        │  │
│  │ Capture  │    │ Transcribe│   │ Entity   │    │ Post-it│  │
│  │ audio    │    │ Extract   │   │ → Brain  │    │ max 15 │  │
│  │ always   │    │ Classify  │   │ → Web    │    │ words  │  │
│  │          │    │ Score     │   │ → People │    │        │  │
│  └─────────┘    └──────────┘    └──────────┘    └────────┘  │
│       ▲                                              │       │
│       └──────────────────────────────────────────────┘       │
│                     (continuous cycle)                         │
└──────────────────────────────────────────────────────────────┘
```

**Performance Requirements:**
- Audio → Transcript: < 500ms
- Transcript → Entity Detection: < 200ms
- Entity → Brain Match: < 300ms
- Total loop: < 2 seconds end-to-end
- Dashboard must feel instant and responsive

---

## 11.1 HYBRID PROCESSING TEST CASE

This section demonstrates how the hybrid architecture handles real-world messy input — the kind of stream-of-consciousness speech that Lighthaus must excel at processing.

### The Raw Input (Capture Service)

**Source:** Local Microphone
**Engine:** Whisper.cpp (running on CPU/Neural Engine)
**Cost:** $0.00

```
"got a new oh boy will it even fit in the backyard how do you know cause
it says it's 6.4 it's a 464 feet four stop pulling 6 foot high. It's like
as tall as me cause I'm 6 foot no I'm 6 foot one 616."
```

**Why this is a perfect test case:**
- Stammering/self-correction ("6 foot no I'm 6 foot one")
- Transcription hallucination ("464 feet" — impossible for a backyard object)
- Implied context (comparing object height to self)
- Missing explicit subject ("a new oh boy" — what is it?)
- Contradictions that need resolution

### The Processing (Local Intel Service)

**Engine:** Llama 3.2 3B (Local Device)
**Task:** Repair transcription errors & Extract structured data
**Latency:** ~400ms (Apple Silicon), ~1-2s (Intel Mac), ~500ms-3s (Android varies)

**Model Reasoning Chain:**
1. Subject: New object for backyard (type unknown)
2. Dimensions: "6.4" likely means 6×4 feet. "464 feet" rejected (context: "backyard" implies reasonable dimensions)
3. Height: "6 foot high" confirmed
4. User height: Self-correction detected → "6'1" is the correct value
5. Intent: Checking if object will fit

### The Output (Structured Extraction)

```json
{
  "intent": "check_fit",
  "entities": [
    {
      "type": "OBJECT",
      "name": null,
      "confidence": 0.40,
      "dimensions": {
        "width": { "value": "6 feet", "confidence": 0.70 },
        "depth": { "value": "4 feet", "confidence": 0.65 },
        "height": { "value": "6 feet", "confidence": 0.85 }
      },
      "notes": "Object type unknown - needs follow-up"
    },
    {
      "type": "LOCATION",
      "name": "Backyard",
      "confidence": 0.95
    }
  ],
  "memory_update": {
    "user_height": {
      "value": "6'1\"",
      "confidence": 0.92,
      "source": "self-correction detected"
    }
  },
  "follow_up_needed": [
    "What type of object is this? (shed, trampoline, hot tub, etc.)"
  ],
  "policy_classification": "🟡 YELLOW",
  "suggested_action": {
    "action": "save_dimensions",
    "requires_confirmation": true
  }
}
```

### Per-Field Confidence Scoring

The architecture produces **per-field confidence**, not one global score:

| Field | Confidence | Reasoning |
|-------|------------|-----------|
| Object type | 0.40 | Never explicitly stated |
| Width (6 feet) | 0.70 | Inferred from "6.4" pattern |
| Depth (4 feet) | 0.65 | Inferred, could be 6×4 or 4×6 |
| Height (6 feet) | 0.85 | Explicitly stated "6 foot high" |
| User height (6'1") | 0.92 | Self-correction = higher confidence |
| Location (backyard) | 0.95 | Explicitly stated |
| Intent (check_fit) | 0.75 | Implicit from "will it fit" |

**Confidence thresholds:**
- ≥0.90: Auto-file to brain (green)
- 0.70-0.89: File with notification (yellow)
- 0.50-0.69: Add to review queue
- <0.50: Flag for follow-up or discard

### The User Experience (Dashboard)

```
[MEMORY UPDATED] 🧠 I've noted that you are 6'1".

[NEW ITEM DETECTED] 📏 Backyard Project
  • Dimensions: 6' × 4' × 6' high (needs confirmation)
  • Location: Backyard
  • Status: ⚠️ Object type unknown

[FOLLOW-UP] 💬 "What are you measuring? A shed, playhouse, or something else?"

[SUGGESTION] 💡 "Would you like me to save these dimensions to your projects list?"
```

### Multi-Turn Context Handling

What happens when 30 seconds later the user says:

```
"Actually make that 8 feet wide, Lucy wants more space"
```

**The system must:**
1. Associate this with the previous extraction (same conversation context)
2. Update dimensions: width 6' → 8'
3. Recognize "Lucy" as a person entity
4. Link Lucy to existing contacts if match found
5. Note that Lucy has input on backyard decisions (relationship context)

**Updated extraction:**
```json
{
  "entity_update": {
    "id": "backyard_project_001",
    "dimensions": {
      "width": { "value": "8 feet", "confidence": 0.90, "updated_from": "6 feet" }
    }
  },
  "new_entity": {
    "type": "PERSON",
    "name": "Lucy",
    "confidence": 0.85,
    "context": "Has input on backyard decisions",
    "relationship": "likely_family_member"
  }
}
```

### Contradiction Resolution Rules

The user said both "6 foot" and "6 foot one" about their height. The model correctly picked "6'1" because self-correction indicates higher confidence.

**Resolution rules when conflicts arise:**

| Scenario | Resolution | Example |
|----------|------------|---------|
| Self-correction in same utterance | Use the correction | "6 foot no 6 foot one" → 6'1" |
| New value vs. existing memory | Compare confidence + recency | If existing has 0.95 conf, new needs 0.90+ to update |
| Explicit correction | Always update | "Actually I'm 6'2" → update regardless of prior confidence |
| Contradiction with no correction | Flag for review | "I'm 6 feet" in one context, "I'm 5'11" in another |

**Conflict detection query:**
```
IF new_value != existing_value AND
   same_entity AND
   confidence_delta < 0.20 AND
   no_explicit_correction
THEN add_to_review_queue("Height conflict detected")
```

### Cloud Escalation Scenarios

The hybrid model processes locally when possible, but knows when to escalate:

| Trigger | Action | Example |
|---------|--------|---------|
| Confidence < 0.50 on critical field | Escalate to cloud LLM | Object type unknown, user asking for action |
| Context window exceeded | Summarize locally, send summary to cloud | Very long conversation with many entities |
| User requests deep analysis | Route to cloud | "Research the best 6×4 sheds under $500" |
| Complex intent detection | Cloud verification | Ambiguous between "save for later" vs "buy now" |
| Privacy-sensitive override | Keep local regardless | User has "never cloud" setting enabled |

**Escalation cost tracking:**
```
Local processing: $0.00
Cloud escalation (this segment): $0.02 (if triggered)
User's daily cloud budget: $0.50
Remaining: $0.48
```

### Latency Budget

| Device | Local LLM | Acceptable | Fallback Strategy |
|--------|-----------|------------|-------------------|
| M1/M2/M3 Mac | Llama 3.2 3B | < 500ms | N/A - always fast enough |
| Intel Mac (2019+) | Llama 3.2 3B | < 2s | Truncate context if > 2s |
| iPhone 14+ | Llama 3.2 1B | < 600ms | Use smaller model |
| iPhone 12-13 | Phi-2 | < 1s | Defer non-urgent to batch |
| Android flagship | Llama 3.2 3B | < 1s | Device-specific tuning |
| Android mid-range | Gemma 2B | < 2s | Aggressive context pruning |

**If latency budget exceeded:**
1. Return partial extraction (what's already processed)
2. Queue remainder for batch processing
3. Update UI when batch completes
4. Never block the Infinite Loop

### What This Test Case Validates

| Principle | Validated | Evidence |
|-----------|-----------|----------|
| Privacy-first | ✅ | Cloud never heard about backyard project |
| Cost efficiency | ✅ | $0.00 for local processing |
| Error correction | ✅ | "464 feet" rejected via context |
| Passive memory capture | ✅ | User height saved automatically |
| Per-field confidence | ✅ | Different confidence for each extracted field |
| Multi-turn context | ✅ | Subsequent utterance updates same entity |
| Contradiction resolution | ✅ | Self-correction detected and applied |
| Policy integration | ✅ | Action classified as 🟡 Yellow |
| Graceful degradation | ✅ | Unknown object type flagged, not guessed |

---

## 12. INSTALL WIZARD — DETAILED FLOW

```
STEP 1: Welcome
  "Hi! I'm Lighthaus, your second brain. Let's set you up."
  [Continue]

STEP 2: Voice Enrollment
  "Read this passage aloud so I can learn your voice."
  [30-second calibration recording]
  "Got it! I'll know when it's you speaking."

STEP 3: Choose Your AI
  "Which AI would you like me to use?"
  ☐ Claude (Anthropic) — recommended
  ☐ ChatGPT (OpenAI)
  ☐ Gemini (Google)
  ☐ Local model (advanced)
  [Log into your account] OR [Enter API key manually]

STEP 4: Connect Your World
  "I found these apps on your device. Which should I connect to?"
  
  ✅ Apple Mail (3 accounts detected)
  ✅ Google Calendar
  ✅ Apple Calendar (shared: "Family" with Lucy)
  ☐ LinkedIn
  ☐ Slack
  ☐ iMessage
  ☐ Safari bookmarks
  ☐ Apple Notes
  ☐ iCloud Drive
  [Connect Selected]

STEP 5: Set Your Preferences
  "How proactive should I be?"
  ○ Gentle — only surface critical info
  ● Balanced — surface relevant info during conversations
  ○ Aggressive — surface everything I find

  "How should I handle your ideas?"
  ○ Just save them
  ● Save and research when I ask
  ○ Research everything automatically

STEP 6: Security Level
  "How secure should we be?"
  ● Standard (encrypted, cloud-synced)
  ○ Enhanced (end-to-end encrypted)
  ○ Self-hosted (you provide the server)

STEP 7: Ready!
  "You're all set. Start talking — I'm listening."
```

---

## 13. COST ESTIMATION FRAMEWORK

### Cloud Provider Stack

| Component | Provider | Service | Cost Model | In Financial Model |
|-----------|----------|---------|------------|-------------------|
| **Transcription (Cloud)** | OpenAI | Whisper API | $0.006/min | ✅ $3.50/user/mo |
| **Transcription (Local)** | Local | Whisper.cpp | Free | ✅ $0 |
| **AI Extraction (Cloud)** | Anthropic | Claude API | $3/M in, $15/M out | ✅ $5/user/mo |
| **AI Extraction (Local)** | Local | Llama 3.2 3B | Free | ✅ $0 |
| **Embeddings** | OpenAI | text-embedding-3-small | $0.02/1M tokens | ✅ $2/user/mo |
| **Vector Database** | Supabase | pgvector | $25/mo base | ✅ $1.50/user/mo |
| **Sync Service** | PowerSync | SQLite↔Postgres | $0-99/mo | ✅ $1.00/user/mo |
| **Idea Research** | Perplexity/Tavily | Search API | Per-query | ✅ $2.50/user/mo |
| **TTS (optional)** | OpenAI/ElevenLabs | TTS API | $15/M chars | ⚠️ Add-on tier |

### Per-User Monthly Costs (Hybrid Model vs. Cloud-Only)

| Service | Cloud-Only | Hybrid Model | Savings |
|---------|------------|--------------|---------|
| Transcription | ~$53/mo | ~$3.50/mo | **93%** |
| AI Extraction | ~$15/mo | ~$5.00/mo | **67%** |
| Embeddings | ~$2/mo | ~$2.00/mo | 0% |
| TTS (if enabled) | ~$15/mo | ~$15/mo | 0% |
| Idea Research | ~$5/mo | ~$2.50/mo | **50%** |
| Cloud Database + Sync | ~$25/mo | ~$2.50/mo | **90%** |
| **TOTAL PER USER** | **~$115/mo** | **~$16/mo** | **86%** |

**The hybrid model makes the $29-49/month subscription profitable from day one.**

### Profitability at Scale

| Users | Fixed Costs | Variable @$16/user | Total Costs | Revenue @$49 | Profit | Margin |
|-------|-------------|-------------------|-------------|--------------|--------|--------|
| 50 | $500 | $800 | $1,300 | $2,450 | $1,150 | 47% |
| 100 | $500 | $1,600 | $2,100 | $4,900 | $2,800 | 57% |
| 500 | $500 | $8,000 | $8,500 | $24,500 | $16,000 | 65% |
| 1,000 | $500 | $16,000 | $16,500 | $49,000 | $32,500 | 66% |
| 10,000 | $500 | $160,000 | $160,500 | $490,000 | $329,500 | 67% |

**Break-even: ~16 users at $49/month with $16/user variable cost**

### Token Bundle Strategy

| Bundle | Tokens | Price | Use Case |
|--------|--------|-------|----------|
| Starter | 500K/mo | Included in $29 | Basic extraction + digest |
| Pro | 2M/mo | Included in $49 | + Idea research + voice |
| Enterprise | 5M/mo | Included in $99 | + Autonomous research |
| Unlimited | Pay-as-go | +$25/mo | Heavy users, no caps |

---

## 14. VALIDATION PLAN

### How to Validate This Architecture

1. **Export this document as MD**
2. **Feed into Claude (separate conversation):** "Review this architecture for a personal AI assistant. Identify weaknesses, missing dependencies, scaling concerns, and security gaps."
3. **Feed into ChatGPT:** Same prompt — get a second perspective
4. **Feed into Gemini:** Same prompt — third perspective
5. **Compile feedback** into a single document
6. **Iterate** on the architecture based on AI feedback

### Questions for AI Reviewers

- Are there circular dependencies I've missed?
- Which microservice boundaries are wrong?
- Is the security model sufficient for handling personal data?
- What's the weakest link in the cross-platform strategy?
- How would you handle the voice fingerprint enrollment technically?
- Is the Infinite Loop performance target (< 2 seconds) realistic?
- What happens when a user has 10,000+ ideas in their database?
- How should conflict resolution work when phone and laptop both modify the same item offline?

---

## 15. IMMEDIATE NEXT STEPS

| Priority | Action | Output |
|----------|--------|--------|
| 1 | **Reactivate backend** — Upgrade Supabase to paid OR provision Neon | Working cloud database |
| 2 | **Fix broken features** — Playback, transcript chunking, overlay breakout | Stable desktop app |
| 3 | **Refactor MCP to microservices** — Start with splitting capture + intel + data | Clean dependency map |
| 4 | **Build voice enrollment** — Speaker identification PoC | Owner vs. other detection |
| 5 | **Abstract AI provider** — Make Intel Service AI-agnostic | Support Claude + GPT + Gemini |
| 6 | **Build install wizard** — Device scanning + OAuth flows | User-friendly onboarding |
| 7 | **iOS companion** — View/search only, then add recording | Cross-platform proof |
| 8 | **Idea Center MVP** — On-demand research mode only | Validate the concept |
| 9 | **TTS integration** — Start with system voices, upgrade later | Voice interaction |
| 10 | **Feed this doc to 3 AIs** — Get architecture validation | Refined architecture |

---

## 16. CHANGELOG

### Version 3.0 (February 1, 2026) — "Investable Architecture"

**Status: 🟢 VALIDATED** — Gemini confirmed this is now "a defensible, investable architecture."

| Area | Change | Rationale |
|------|--------|-----------|
| **Section 8 Fix** | Renamed "Shared Backend" → "Hybrid Backend", updated architecture diagram | Consistency with cost model |
| **Sync Engine** | Added PowerSync/ElectricSQL recommendation, detailed architecture | Avoid 6-month "hand-rolled sync" nightmare |
| **Windows Acceleration** | Added ONNX Runtime GenAI strategy for NPU/DirectML | Battery life & performance on corporate laptops |
| **Hardware Table** | Per-platform acceleration targets (CoreML, ONNX, NNAPI) | Clear implementation path |
| **Cost Update** | Infrastructure $0.50 → $1.50 (includes managed sync) | Realistic sync service cost |
| **Profitability** | Updated tables: $16/user, break-even ~16 users | Accurate margin calculations |

**Gemini's Final Verdict:**
> "This is now a defensible, investable architecture. Your Immediate 'Go' Plan: Lock this document — it is V3.0 ready."

---

### Version 2.1 (February 1, 2026) — AI Feedback Integration

Changes incorporated from ChatGPT, Gemini, and Claude review sessions:

| Area | Change | Rationale |
|------|--------|-----------|
| **Pricing** | Concrete prices: Starter $29, Pro $49, Enterprise $99 | Market positioning clarity |
| **Cost Model** | Added hybrid model with $16/user variable (down from $115) | 86% cost reduction via local processing |
| **Cost Breakdown** | Per-component cost table with cloud providers | Transparency on where money goes |
| **Cost Control** | 5 strategies: VAD gating, local-first, batching, limits, caching | Path to profitability at any scale |
| **Policy Engine** | NEW: 🟢/🟡/🔴 action classification with adaptive learning | Safety layer for autonomous actions |
| **Hybrid Test Case** | NEW: Complete processing example with messy real-world input | Architecture validation |
| **Per-Field Confidence** | Confidence scores per extracted field, not global | Better uncertainty handling |
| **Multi-Turn Context** | Rules for associating subsequent utterances | Conversational continuity |
| **Contradiction Resolution** | Self-correction detection, conflict rules | Data integrity |
| **Cloud Escalation** | Triggers and cost tracking for local→cloud handoff | Graceful degradation |
| **Latency Budgets** | Per-device expectations with fallback strategies | Cross-platform reliability |
| **Dependency Map** | Added Policy Engine to architecture flow | Complete dependency picture |
| **Failure Scenarios** | Added Policy Engine safe-failure mode | Reliability planning |

---

### Version 2.0 (January 31, 2026) — Initial Architecture

Original document with microservice definitions, dependency map, and competitive analysis.

---

### Interactive Documentation

An interactive HTML version of this architecture is available with:
- D3.js force-directed neural graph visualization
- Clickable nodes showing all dependencies and connections
- Live financial calculator with sliders
- Expandable UI mockups
- Settings category explorer

**Version History:**
- `lighthaus-visualisation-v2.1.html` — V2.1 visualization
- `index.html` — Current (V3.0) visualization

---

## 17. IMMEDIATE "GO" PLAN

**Gemini's recommended prototype sequence:**

| Step | Goal | Validation |
|------|------|------------|
| 1 | Record audio on laptop | ✓ Can capture system + mic audio |
| 2 | Transcribe locally (Whisper.cpp) | ✓ < 500ms latency on target hardware |
| 3 | Save to SQLite | ✓ Offline-first storage working |
| 4 | Sync to phone (PowerSync) | ✓ Changes appear on both devices |
| 5 | Extract with local LLM (Llama 3.2) | ✓ Structured data from messy input |

**If you can do that loop, you have a business.**

---

*Document locked as V3.0 on February 1, 2026. This architecture has been validated by Claude, ChatGPT, and Gemini. Ready for prototype implementation.*
