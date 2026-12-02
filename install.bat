@echo off
setlocal enabledelayedexpansion

echo ============================================================
echo   AI Media Studio - Installer
echo   Version 1.0
echo ============================================================
echo.

REM Check Node.js
where node >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] Node.js is not installed or not on your PATH.
    echo.
    echo Please download and install Node.js v18 or higher ^(LTS recommended^) from:
    echo   https://nodejs.org/
    echo.
    echo After installing, open a NEW CMD window and re-run this script.
    pause
    exit /b 1
)

for /f "tokens=1 delims=v." %%i in ('node -v') do set NODE_MAJOR=%%i
for /f "tokens=*" %%i in ('node -v') do set NODE_FULL=%%i
echo [OK] Found Node.js !NODE_FULL!

if !NODE_MAJOR! LSS 18 (
    echo [ERROR] Node.js v18 or higher is required. Found !NODE_FULL!.
    echo Please upgrade at https://nodejs.org/
    pause
    exit /b 1
)

where npm >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] npm was not found. Please reinstall Node.js from https://nodejs.org/
    pause
    exit /b 1
)
for /f "tokens=*" %%i in ('call npm -v') do set NPM_VER=%%i
echo [OK] Found npm v!NPM_VER!

REM Check FFmpeg (helpful notice if missing; app also bundles ffmpeg-static)
where ffmpeg >nul 2>&1
if %errorlevel% neq 0 (
    echo [TIP] FFmpeg was not detected on PATH. Video rendering needs FFmpeg.
    echo       The app bundles ffmpeg-static ^(downloaded during npm install^).
    echo       If the bundled download fails, install via: winget install Gyan.FFmpeg
    echo       and set FFMPEG_PATH in .env if needed.
) else (
    echo [OK] Found FFmpeg on PATH.
)

cd /d "%~dp0"

echo.
echo ============================================================
echo   Setting up AI Media Studio
echo ============================================================

if not exist ".env" (
    if exist ".env.example" (
        echo [INFO] Creating .env from .env.example...
        copy ".env.example" ".env" >nul
        echo [INFO] Created .env. Edit .env to add your API keys.
    )
) else (
    echo [OK] .env already exists, keeping existing file.
)

echo [INFO] Installing dependencies...
call npm install
if %errorlevel% neq 0 (
    echo [ERROR] Failed to install dependencies.
    echo [INFO] If ffmpeg-static download failed, run: npm install --ignore-scripts
    echo        then place an ffmpeg binary at node_modules/ffmpeg-static/ffmpeg
    pause
    exit /b 1
)
echo [OK] Dependencies installed.

echo.
echo [INFO] Building frontend + backend...
call npm run build
if %errorlevel% neq 0 (
    echo [ERROR] Build failed.
    pause
    exit /b 1
)
echo [OK] Build successful.

echo.
echo ============================================================
echo   Installation Complete!
echo ============================================================
echo.
echo Next steps:
echo   1. Edit .env - add your PUBLORA_API_KEY ^(and optionally GEMINI_API_KEY^)
echo   2. For safe testing, set PUBLORA_MOCK=true so nothing publishes to real accounts
echo   3. Run start.bat to launch the application
echo.
echo Application URL:  http://localhost:4000
echo.
pause
