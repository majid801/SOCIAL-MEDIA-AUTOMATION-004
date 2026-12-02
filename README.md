# AI Media Studio + AutoSocial AI

> **AI-powered media creation, FFmpeg video pipeline, and Publora-powered social media automation platform**

Generate AI images, videos, voiceovers, music, YouTube Shorts, and Instagram Reels in **AI Media Studio**, connect your real social accounts via **Publora**, and publish, schedule, reschedule, retry, or sync posts directly — plus hand off assets into **AutoSocial AI** for AI campaign planning and Instagram publishing.

---

## Table of Contents

1. [Overview](#overview)
2. [Features](#features)
3. [System Requirements](#system-requirements)
4. [Quick Start (Windows 11 CMD)](#quick-start-windows-11-cmd)
5. [Installation](#installation)
6. [Configuration](#configuration)
7. [Running the Application](#running-the-application)
8. [Application URLs](#application-urls)
9. [API Keys & Firebase Setup](#api-keys--firebase-setup)
10. [Social Media & AutoSocial Bridge](#social-media--autosocial-bridge)
11. [Troubleshooting](#troubleshooting)
12. [Windows CMD Reference](#windows-cmd-reference)
13. [Project Structure](#project-structure)
14. [Known Limitations](#known-limitations)

---

## Overview

This package includes both applications configured to run side by side locally on Windows 11 (while remaining configurable for cloud deployments):

| Application | Default URL | Backend & Runtime |
|---|---|---|
| **AI Media Studio** | `http://localhost:4000` | React 18 + Vite 6 frontend, Express + FFmpeg backend (`apps/media-studio`) |
| **AutoSocial AI** | `http://localhost:3000` | React 19 + Vite 8 frontend, Express + Firebase + Gemini + FFmpeg backend (`apps/autosocial`) |

---

## Features

### AI Media Studio (`apps/media-studio`)
- **AI Image Generation** — Text-to-image and multi-variation generation with automatic aspect ratios (`1:1`, `9:16`, `16:9`, `4:5`)
- **AI Text-to-Video & Image-to-Video** — Motion zoom/pan rendering with synthesized background music via FFmpeg
- **YouTube Shorts & Instagram Reels Creators** — Script generation, multi-scene rendering, TTS voiceover, burned-in captions, and audio ducking
- **Voice & Audio Studios** — Text-to-speech voiceovers, background music tracks, and sound effects
- **Video Editor & Media Library** — Trim, filter presets, watermark overlays, aspect-ratio conversion, local media persistence
- **Social Media Automation (Publora)** — Direct publishing, scheduling, rescheduling, drafts, retry failed posts, live logs, Content Calendar, and 45-second background sync for **Instagram** and **YouTube**
- **AutoSocial Bridge** — One-click transfer (`Send to AutoSocial`) with caption, hashtags, and media into AutoSocial AI's Content Studio

### AutoSocial AI (`apps/autosocial`)
- **AI Content Studio & Generators** — Gemini-powered Instagram captions, hooks, hashtags, carousels, stories, and image/scene-video generation
- **Publora Instagram Integration** — Real account verification, Content Calendar, Scheduled Queue, Publishing History, Drafts
- **Automation Centre & Background Scheduler** — `node-cron` server-side scheduler with stale-lock recovery and approved auto-publishing
- **Firebase Authentication** — Google Sign-In + server-side Firebase ID token verification (and shared integration key auth for backend bridge)

---

## System Requirements

| Requirement | Minimum | Recommended |
|---|---|---|
| **OS** | Windows 10 (1803+) | Windows 11 |
| **Node.js** | v18.0.0 | v20.x LTS |
| **npm** | v8.0.0 | v10.x |
| **FFmpeg** | Required for video/audio processing | Installed via `winget install Gyan.FFmpeg` or `FFMPEG_PATH` |
| **Disk Space** | 2 GB free | 5 GB free |

---

## Quick Start (Windows 11 CMD)

1. Extract `AI-Media-Studio-AutoSocial-Windows.zip` into a clean folder (e.g. `C:\Projects\ai-media-studio-autosocial`).
2. Open **Command Prompt (CMD)** in that folder and run:
   ```cmd
   install.bat
   ```
3. Configure your API keys in:
   - `apps\media-studio\.env`
   - `apps\autosocial\.env`
4. Launch both apps:
   ```cmd
   start.bat
   ```
5. Open `http://localhost:4000` (AI Media Studio) and `http://localhost:3000` (AutoSocial AI) in your browser.
6. When done, run `stop.bat` to stop only this project's servers safely.

---

## Installation

### 1. Install Node.js & FFmpeg (if missing)
- **Node.js**: Install LTS (v18 or v20+) from https://nodejs.org/, then open a **new** CMD window and check `node --version` and `npm --version`.
- **FFmpeg**: Install easily in Windows 11 via:
  ```cmd
  winget install Gyan.FFmpeg
  ```
  Both apps automatically detect standard Windows WinGet FFmpeg installations as well as `ffmpeg` on `PATH` or a custom `FFMPEG_PATH` in `.env`.

### 2. Run the Installer Script
```cmd
cd /d C:\Projects\ai-media-studio-autosocial
install.bat
```
`install.bat`:
- Verifies `node` (v18+) and `npm`
- Creates `apps\media-studio\.env` and `apps\autosocial\.env` from `.env.example` if missing
- Installs dependencies independently for both apps
- Builds both frontends and backends (`npm run build` in each app)

---

## Configuration

### AI Media Studio (`apps\media-studio\.env`)
```env
PORT=4000
HOST=127.0.0.1
BASE_URL=http://localhost:4000
PUBLORA_API_KEY=your_publora_api_key_here
GEMINI_API_KEY=your_gemini_api_key_here
AUTOSOCIAL_URL=http://localhost:3000
AUTOSOCIAL_API_KEY=change_this_to_a_shared_secret_key
DATA_DIR=./data
STORAGE_DIR=./storage
FFMPEG_PATH=
FFPROBE_PATH=
```

### AutoSocial AI (`apps\autosocial\.env`)
```env
PORT=3000
APP_URL=http://localhost:3000
GEMINI_API_KEY=your_gemini_api_key_here
PUBLORA_API_KEY=your_publora_api_key_here
AUTOSOCIAL_INTEGRATION_KEY=change_this_to_a_shared_secret_key
FIREBASE_PROJECT_ID=sublime-ruler-kt3g1
DATA_DIR=./data
UPLOADS_DIR=./public/uploads
FFMPEG_PATH=
```

> **Important:** Make sure `AUTOSOCIAL_API_KEY` in `apps\media-studio\.env` matches `AUTOSOCIAL_INTEGRATION_KEY` in `apps\autosocial\.env` so the backend-to-backend transfer bridge authenticates cleanly.

---

## Running the Application

### Production Mode (Recommended)
```cmd
start.bat
```
Starts two separate CMD windows using actual `package.json` `npm start` scripts:
- **AI Media Studio** on `http://localhost:4000`
- **AutoSocial AI** on `http://localhost:3000`

### Development Mode (Hot Reload)
```cmd
dev.bat
```
Starts AI Media Studio backend (`npm run dev:server` on `4000`), AI Media Studio Vite frontend (`npm run dev:client` on `5173`), and AutoSocial AI dev server (`npm run dev` on `3000`).

### Stopping Servers Safely
```cmd
stop.bat
```
Stops only Node.js processes listening on ports `4000`, `3000`, and `5173`, plus the launcher CMD windows opened by this project.

---

## Application URLs

| Service | Production URL | Dev Mode URL |
|---|---|---|
| **AI Media Studio UI & API** | http://localhost:4000 | http://localhost:5173 (UI) + http://localhost:4000 (API) |
| **AutoSocial AI UI & API** | http://localhost:3000 | http://localhost:3000 |

---

## API Keys & Firebase Setup

1. **Publora API Key**: Sign in at https://publora.com/, open **Dashboard**, copy your API key, and set `PUBLORA_API_KEY` in `.env` (or connect via **Social Automation -> Publora Integration** in AI Media Studio).
2. **Gemini API Key**: Create a key at https://aistudio.google.com/apikey and set `GEMINI_API_KEY` in `apps\autosocial\.env` (and optionally `apps\media-studio\.env`).
3. **Firebase Auth (AutoSocial AI)**: Default web client configuration lives in `apps\autosocial\firebase-applet-config.json` (and backend verifies tokens against `FIREBASE_PROJECT_ID`). To use your own Firebase project:
   - Update `FIREBASE_PROJECT_ID` in `apps\autosocial\.env`
   - Either replace `apps\autosocial\firebase-applet-config.json` OR set `VITE_FIREBASE_*` variables in `apps\autosocial\.env` and rebuild (`cd apps\autosocial && npm run build`)
   - Ensure `localhost` is listed under Firebase Console -> Authentication -> Settings -> Authorized domains.

---

## Social Media & AutoSocial Bridge

- **Direct Publishing / Scheduling in AI Media Studio**: Generate or select an image/video -> click **Publish to Social** -> choose Instagram and/or YouTube accounts -> set caption, hashtags, YouTube title/privacy/tags -> choose **Publish Now**, **Schedule**, or **Save Draft**.
- **Bridge to AutoSocial AI**: Configure `AUTOSOCIAL_URL=http://localhost:3000` (default) in `apps\media-studio\.env` or in **AutoSocial Integration**, test the connection, and click **Send to AutoSocial** on any generated asset.

---

## Troubleshooting

- **"'node' is not recognized"**: Install Node.js LTS from https://nodejs.org/ and open a new CMD prompt.
- **Port `4000` or `3000` already in use**: Run `stop.bat` first, then run `start.bat`.
- **FFmpeg unavailable on AutoSocial `/api/health`**: Install FFmpeg (`winget install Gyan.FFmpeg`) or set `FFMPEG_PATH` in `.env`.
- **AutoSocial Google Sign-In popup blocked or domain error**: Allow popups for `http://localhost:3000` and verify `localhost` is authorized in your Firebase project's Authentication settings.

---

## Windows CMD Reference

See `CMD_COMMANDS.txt` for copy-pasteable CMD commands using actual `package.json` scripts.

---

## Project Structure

```
ai-media-studio-autosocial/
├── apps/
│   ├── media-studio/      # AI Media Studio (Port 4000)
│   │   ├── server/        # Express API, Publora service, FFmpeg renderer, JSON DB
│   │   ├── src/           # React 18 + Vite 6 + Tailwind frontend
│   │   ├── data/          # Created at runtime (excluded clean in ZIP)
│   │   ├── storage/       # Local images/videos/audio/temp (auto-created at runtime)
│   │   ├── .env.example
│   │   └── package.json
│   └── autosocial/        # AutoSocial AI (Port 3000)
│       ├── server.ts      # Express API, Gemini, Publora, Firebase auth, node-cron scheduler
│       ├── src/           # React 19 + Vite 8 + Tailwind frontend
│       ├── public/        # Static assets & runtime uploads dir
│       ├── .env.example
│       └── package.json
├── shared/                # Shared TypeScript definitions
├── docs/                  # Architecture docs
├── install.bat            # Windows CMD dependency installer & builder
├── start.bat              # Launch both apps in separate CMD windows
├── stop.bat               # Stop only project server processes safely
├── dev.bat                # Launch development mode with hot reload
├── .env.example           # Root environment variable reference
├── CMD_COMMANDS.txt       # Exact Windows CMD commands
└── README.md              # Full documentation
```

---

## Known Limitations

- Real social media publishing, scheduling, and account syncing require a valid **Publora API key** with connected Instagram/YouTube accounts.
- AutoSocial AI Gemini content/image generation and Firebase Sign-In require valid **Gemini API** and **Firebase Auth** access/credentials.
- FFmpeg is required on the host machine for video rendering, Shorts/Reels creation, audio synthesis, and video editing.
- Active internet access is required for Pollinations/Gemini/Publora/Firebase external APIs.
