# AI Media Studio

> **Autonomous AI content creation + Publora-powered Instagram & YouTube automation — one app.**

AI Media Studio generates AI images, videos, voiceovers, music, Reels, and YouTube
Shorts, then researches, generates, previews, schedules, publishes, and verifies
full social-media workflows on a persistent schedule — driven by a natural-language
**AI automation search bar** on the dashboard. Instagram and YouTube accounts are
connected through Publora inside the same app.

---

## Table of Contents

1. [Overview](#overview)
2. [Features](#features)
3. [System Requirements](#system-requirements)
4. [Quick Start (Windows CMD)](#quick-start-windows-cmd)
5. [Installation](#installation)
6. [Configuration](#configuration)
7. [Running the Application](#running-the-application)
8. [Application URLs](#application-urls)
9. [The AI Automation Workflow](#the-ai-automation-workflow)
10. [Dashboard Sections](#dashboard-sections)
11. [Publishing Safety](#publishing-safety)
12. [Testing](#testing)
13. [Troubleshooting](#troubleshooting)
14. [Project Structure](#project-structure)
15. [Known Limitations](#known-limitations)

---

## Overview

A single local application that combines an AI media studio with autonomous social
media automation:

- **AI media generation** — images, voiceovers, music, text-to-video, Reels/Shorts
  (real FFmpeg rendering pipeline).
- **AI automation search bar** — describe a recurring posting task in plain language;
  the agent plans and executes the full workflow.
- **Autonomous persistent scheduler** — timezone-aware cron jobs that run without a
  browser open, with retry handling, duplicate prevention, and execution logs.
- **Publora publishing** — real Instagram (images, Reels, captions, hashtags) and
  YouTube (Shorts, videos, titles, descriptions, thumbnails) via connected accounts.

## Features

### AI Automation Search Bar
Type a natural-language instruction such as:

- `Two Instagram posts daily at 9 AM about AI news`
- `A YouTube Short about Python programming every morning`
- `Reels and YouTube Shorts about renewable energy, three times a week`

The agent parses the intent into a plan (platforms, format, frequency, time,
timezone, post count, topic, cron expression, publish flag) and creates a scheduled
automation that runs the full pipeline automatically.

### Full Content Workflow
Research → Fact Verification → Content Generation → Image/Video Generation →
Preview → Scheduling → Automatic Publishing → Status Verification. Every step is
logged; failures are surfaced honestly (no fake success messages, no hidden errors).

### Media Generation
- **Image** — text-to-image via Pollinations (Flux), with aspect ratios `1:1`,
  `9:16`, `16:9`, `4:5`. Falls back to a labelled FFmpeg-rendered placeholder when
  the image API is unreachable.
- **Voiceover** — text-to-speech via Pollinations (MP3).
- **Audio** — background music synthesised locally with FFmpeg (layered sines,
  genre-aware chords).
- **Text-to-Video** — base image + FFmpeg motion (Ken Burns) + synthesized music.
- **Reels / Shorts** — scripted scenes rendered as images, with synthesized music,
  optional TTS voiceover, burned-in captions, and audio ducking.

### Social Publishing (Publora)
- Discovers only accounts that are actually connected.
- Instagram: images, Reels, captions, hashtags.
- YouTube: Shorts/videos, titles, descriptions, tags, privacy, thumbnails.
- Direct publish, schedule, draft, retry failed posts, and status verification.

### Autonomous Scheduler
- Persistent, backend-only (`node-cron`, timezone-aware, default `Asia/Kolkata`).
- Daily / weekly / monthly / custom cron, multiple posts per run.
- Recurring research + generation + publishing.
- Duplicate-prevention (skips re-runs within 1 minute).
- Retry handling and execution logs.
- Restart recovery: jobs are re-registered on startup and missed runs are caught
  up within the configured window.

### Dashboard Sections
AI Automation, Connected Social Accounts, Content Research, Content Generator,
Media Library, Post Composer, Scheduling Calendar, Scheduled Posts, Published
Posts, Failed Posts, Automation History, Settings.

## System Requirements

| Requirement | Minimum | Recommended |
|---|---|---|
| **OS** | Windows 10 (1803+) | Windows 11 |
| **Node.js** | v18.0.0 | v20.x LTS |
| **npm** | v8.0.0 | v10.x |
| **FFmpeg** | Required for video/audio | Bundled via `ffmpeg-static` or `winget install Gyan.FFmpeg` |
| **Disk Space** | 2 GB free | 5 GB free |

## Quick Start (Windows CMD)

1. Extract the project zip into a folder (e.g. `C:\Projects\ai-media-studio`).
2. Open **Command Prompt** there and run:
   ```cmd
   install.bat
   ```
3. Edit `.env` to add your API keys (or set `PUBLORA_MOCK=true` for safe testing).
4. Launch the app:
   ```cmd
   start.bat
   ```
5. Open `http://localhost:4000` in your browser.
6. When done, run `stop.bat`.

## Installation

### 1. Node.js & FFmpeg
- **Node.js**: Install LTS from https://nodejs.org/, then open a new CMD window and
  check `node --version` and `npm --version`.
- **FFmpeg**: The app bundles `ffmpeg-static` (downloaded during `npm install`). If
  that download is blocked, install via `winget install Gyan.FFmpeg` and optionally
  set `FFMPEG_PATH` in `.env`.

### 2. Run the Installer
```cmd
cd /d C:\Projects\ai-media-studio
install.bat
```
`install.bat` verifies Node/npm, creates `.env` from `.env.example` if missing,
installs dependencies, and builds the frontend + backend.

## Configuration

Edit `.env` (copied from `.env.example`):

```env
PORT=4000
HOST=0.0.0.0
BASE_URL=http://localhost:4000

PUBLORA_API_KEY=your_publora_api_key_here
PUBLORA_BASE_URL=https://api.publora.com/api/v1
PUBLORA_MOCK=false

GEMINI_API_KEY=
GEMINI_MODEL=gemini-2.0-flash
POLLINATIONS_API_KEY=
POLLINATIONS_BASE_URL=https://gen.pollinations.ai
POLLINATIONS_IMAGE_MODEL=flux

DEFAULT_TIMEZONE=Asia/Kolkata
ALLOW_PUBLISH=true
CATCHUP_WINDOW_MINUTES=120
MAX_RETRIES=3

DATA_DIR=./data
STORAGE_DIR=./storage
FFMPEG_PATH=
FFPROBE_PATH=
```

> **Important:** API keys live only in the backend `.env` and are never exposed to
> the frontend. Set `PUBLORA_MOCK=true` to test the full pipeline without touching
> real accounts.

## Running the Application

### Production Mode (Recommended)
```cmd
start.bat
```
Runs `npm start` (the bundled server `dist-server/index.mjs`), serving the API and
the built frontend on `http://localhost:4000`.

### Development Mode (Hot Reload)
```cmd
dev.bat
```
Starts the backend (`npm run dev:server`, port 4000) and the Vite frontend
(`npm run dev:client`, port 5173 — open this URL in the browser; the Vite dev
server proxies `/api` and `/storage` to the backend).

### Stopping
```cmd
stop.bat
```
Stops only this project's Node processes on ports 4000/5173 and closes the launcher
windows.

## Application URLs

| Service | Production URL | Dev Mode URL |
|---|---|---|
| **AI Media Studio (UI + API)** | http://localhost:4000 | http://localhost:5173 (UI) + http://localhost:4000 (API) |

## The AI Automation Workflow

When you create an automation from the search bar, the backend:

1. **Parses** the natural-language prompt into a structured plan.
2. **Registers** a cron job with the timezone-aware scheduler.
3. On each trigger, runs the full pipeline:
   - **Research** — RSS feeds (with a synthesized-brief fallback marked `live:false`).
   - **Fact verification** — corroborates key claims.
   - **Content generation** — Gemini → Pollinations → offline structured template
     (first available wins; the engine used is recorded).
   - **Media generation** — images/carousels or Reel/Short composition.
   - **Preview & scheduling** — creates a Publora post, uploads media.
   - **Automatic publishing** — respects the publish guard.
   - **Status verification** — confirms the post's actual status.
4. **Logs** the execution and records created/published counts.

You can also trigger a run manually with **Run now**, pause/resume, or delete.

## Dashboard Sections

- **AI Automation** — the search bar + your scheduled automations (run/pause/resume/delete).
- **Connected Social Accounts** — only real connected Instagram/YouTube accounts;
  test, disconnect, reconnect.
- **Content Research** — topic research, key points, fact verification, sources.
- **Content Generator** — image, voiceover, audio, text-to-video, Reels/Shorts.
- **Media Library** — browse, upload, delete generated/uploaded media.
- **Post Composer** — manually compose and publish/schedule/draft a post.
- **Scheduling Calendar** — month view of scheduled posts.
- **Scheduled / Published / Failed Posts** — filterable post lists with retry/delete.
- **Automation History** — per-run execution logs with expandable detail.
- **Settings** — timezone, publish guard, system status.

## Publishing Safety

- Publishing only occurs when **both** the global `ALLOW_PUBLISH` setting and the
  per-automation publish flag are true. Otherwise posts are saved as drafts.
- `PUBLORA_MOCK=true` simulates the entire Publora publish lifecycle in memory — no
  real posts are ever created. Use this for safe testing.
- No fake accounts, followers, or simulated connection statuses are shown.

## Testing

```cmd
npm run test:ffmpeg   REM FFmpeg health check
npm run test:suite    REM Full API + media pipeline test suite
```

The test suite exercises: health, voiceover, audio, image, text-to-video, Reels,
the integration bridge, and media listing. Generation endpoints that depend on
external APIs (Pollinations) return honest errors when the network is unavailable —
no fake successes. The local FFmpeg pipelines (audio, Reels/Shorts) work offline.

## Troubleshooting

- **"'node' is not recognized"**: Install Node.js LTS and open a new CMD prompt.
- **Port 4000 already in use**: Run `stop.bat` first, then `start.bat`.
- **FFmpeg unavailable**: Install via `winget install Gyan.FFmpeg` or set `FFMPEG_PATH`.
- **`npm install` fails on the ffmpeg-static download**: Run
  `npm install --ignore-scripts`, then place an ffmpeg binary at
  `node_modules/ffmpeg-static/ffmpeg` (or install FFmpeg and set `FFMPEG_PATH`).
- **Image/voiceover/text-to-video errors**: These use the Pollinations API. Ensure
  outbound access to `https://gen.pollinations.ai`. Audio and Reel/Short
  composition use the local FFmpeg pipeline and work offline.
- **Posts stay as drafts**: Set `ALLOW_PUBLISH=true`, and confirm `PUBLORA_MOCK`
  is `false` for real publishing.

## Project Structure

```
ai-media-studio/
├── server/                  # Express API + services
│   ├── config.ts            # env-based config (keys, timezone, paths)
│   ├── db.ts                # dependency-free atomic JSON DB (data/database.json)
│   ├── routes.ts            # full /api router
│   ├── index.ts             # Express app: API, /storage, SPA, scheduler boot
│   └── services/
│       ├── ffmpeg.ts        # FFmpeg rendering (image motion, music, composeReel, …)
│       ├── pollinations.ts  # real Pollinations client (image, TTS, chat, text)
│       ├── publora.ts       # real Publora client + in-memory mock mode
│       ├── content.ts       # content engine (Gemini → Pollinations → offline)
│       ├── research.ts      # RSS research + fact verification
│       ├── media.ts         # local media storage + metadata
│       ├── scheduler.ts     # persistent timezone-aware cron engine
│       └── automation.ts    # NL parsing + full workflow execution
├── src/                     # React 18 + Vite + Tailwind frontend
│   ├── App.tsx              # layout, dashboard, AI automation search bar
│   ├── api.ts               # API client
│   └── sections/            # one component per dashboard section
├── data/                    # runtime database (auto-created)
├── storage/                 # generated media (auto-created)
├── dist/                    # built frontend (auto-created by npm run build)
├── dist-server/             # bundled server (auto-created by npm run build)
├── install.bat              # Windows CMD installer & builder
├── start.bat                # launch production server
├── dev.bat                  # launch dev servers (hot reload)
├── stop.bat                 # stop project servers safely
├── .env.example             # environment template
├── CMD_COMMANDS.txt         # exact Windows CMD commands
└── README.md
```

## Known Limitations

- Real social media publishing requires a valid **Publora API key** with connected
  Instagram/YouTube accounts.
- AI image/voiceover/text-to-video generation uses the **Pollinations** API and
  requires outbound internet access to `https://gen.pollinations.ai`. Audio/music
  synthesis and Reel/Short composition run locally via FFmpeg.
- Gemini content generation requires a valid **GEMINI_API_KEY**; otherwise the app
  uses Pollinations or the offline structured-template engine.
- FFmpeg is required for video rendering; it is bundled via `ffmpeg-static` or can
  be provided via `FFMPEG_PATH`.
