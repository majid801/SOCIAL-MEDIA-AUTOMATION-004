@echo off
setlocal enabledelayedexpansion

echo ============================================================
echo   AI Media Studio + AutoSocial AI - Installer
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

REM Check Node.js version
for /f "tokens=1 delims=v." %%i in ('node -v') do set NODE_MAJOR=%%i
for /f "tokens=*" %%i in ('node -v') do set NODE_FULL=%%i
echo [OK] Found Node.js %NODE_FULL%

if !NODE_MAJOR! LSS 18 (
    echo [ERROR] Node.js v18 or higher is required. Found %NODE_FULL%.
    echo Please upgrade at https://nodejs.org/
    pause
    exit /b 1
)

REM Check npm
where npm >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] npm was not found. Please reinstall Node.js from https://nodejs.org/
    pause
    exit /b 1
)
for /f "tokens=*" %%i in ('call npm -v') do set NPM_VER=%%i
echo [OK] Found npm v!NPM_VER!

REM Check FFmpeg (helpful notice if missing)
where ffmpeg >nul 2>&1
if %errorlevel% neq 0 (
    if exist "%LOCALAPPDATA%\Microsoft\WinGet\Links\ffmpeg.exe" (
        echo [OK] Found FFmpeg via WinGet.
    ) else (
        echo [TIP] FFmpeg was not detected on PATH. Video rendering/editing needs FFmpeg.
        echo       You can install it anytime via: winget install Gyan.FFmpeg
    )
) else (
    echo [OK] Found FFmpeg on PATH.
)

echo.
echo ============================================================
echo   Step 1: Setting up AI Media Studio
echo ============================================================

cd /d "%~dp0apps\media-studio"

if not exist ".env" (
    if exist ".env.example" (
        echo [INFO] Creating apps\media-studio\.env from .env.example...
        copy ".env.example" ".env" >nul
        echo [INFO] Created .env. Edit apps\media-studio\.env to add your API keys.
    )
) else (
    echo [OK] apps\media-studio\.env already exists, keeping existing file.
)

echo [INFO] Installing AI Media Studio dependencies...
call npm install
if %errorlevel% neq 0 (
    echo [ERROR] Failed to install AI Media Studio dependencies.
    pause
    exit /b 1
)
echo [OK] AI Media Studio dependencies installed.

echo.
echo [INFO] Building AI Media Studio ^(frontend + backend^)...
call npm run build
if %errorlevel% neq 0 (
    echo [ERROR] AI Media Studio build failed.
    pause
    exit /b 1
)
echo [OK] AI Media Studio built successfully.

echo.
echo ============================================================
echo   Step 2: Setting up AutoSocial AI
echo ============================================================

cd /d "%~dp0apps\autosocial"

if not exist ".env" (
    if exist ".env.example" (
        echo [INFO] Creating apps\autosocial\.env from .env.example...
        copy ".env.example" ".env" >nul
        echo [INFO] Created .env. Edit apps\autosocial\.env to add your API keys.
    )
) else (
    echo [OK] apps\autosocial\.env already exists, keeping existing file.
)

echo [INFO] Installing AutoSocial AI dependencies...
call npm install
if %errorlevel% neq 0 (
    echo [ERROR] Failed to install AutoSocial AI dependencies.
    pause
    exit /b 1
)
echo [OK] AutoSocial AI dependencies installed.

echo.
echo [INFO] Building AutoSocial AI ^(frontend + backend^)...
call npm run build
if %errorlevel% neq 0 (
    echo [ERROR] AutoSocial AI build failed.
    pause
    exit /b 1
)
echo [OK] AutoSocial AI built successfully.

echo.
echo ============================================================
echo   Installation Complete!
echo ============================================================
echo.
echo Next steps:
echo   1. Edit apps\media-studio\.env - add your PUBLORA_API_KEY ^(and GEMINI_API_KEY^)
echo   2. Edit apps\autosocial\.env   - add your GEMINI_API_KEY and PUBLORA_API_KEY
echo   3. Ensure AUTOSOCIAL_API_KEY and AUTOSOCIAL_INTEGRATION_KEY match if customized
echo   4. Run start.bat to launch both applications
echo.
echo Application URLs:
echo   AI Media Studio:  http://localhost:4000
echo   AutoSocial AI:    http://localhost:3000
echo.
pause
