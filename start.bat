@echo off
setlocal enabledelayedexpansion

echo ============================================================
echo   AI Media Studio + AutoSocial AI - Startup
echo ============================================================
echo.

REM Check Node.js
where node >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] Node.js is not installed or not on your PATH.
    pause
    exit /b 1
)

REM Check that builds exist
if not exist "%~dp0apps\media-studio\dist-server\index.mjs" (
    echo [ERROR] AI Media Studio is not built yet.
    echo Run install.bat first, or run manually:
    echo   cd apps\media-studio ^&^& npm install ^&^& npm run build
    pause
    exit /b 1
)

if not exist "%~dp0apps\media-studio\dist\index.html" (
    echo [ERROR] AI Media Studio frontend build ^(dist\index.html^) is missing.
    echo Run install.bat first, or run: cd apps\media-studio ^&^& npm run build
    pause
    exit /b 1
)

if not exist "%~dp0apps\autosocial\dist-server\server.mjs" (
    echo [ERROR] AutoSocial AI is not built yet.
    echo Run install.bat first, or run manually:
    echo   cd apps\autosocial ^&^& npm install ^&^& npm run build
    pause
    exit /b 1
)

if not exist "%~dp0apps\autosocial\dist\index.html" (
    echo [ERROR] AutoSocial AI frontend build ^(dist\index.html^) is missing.
    echo Run install.bat first, or run: cd apps\autosocial ^&^& npm run build
    pause
    exit /b 1
)

REM Ensure .env files exist (auto-copy from .env.example if missing)
if not exist "%~dp0apps\media-studio\.env" (
    if exist "%~dp0apps\media-studio\.env.example" (
        echo [WARNING] apps\media-studio\.env not found. Copying from .env.example...
        copy "%~dp0apps\media-studio\.env.example" "%~dp0apps\media-studio\.env" >nul
    )
)

if not exist "%~dp0apps\autosocial\.env" (
    if exist "%~dp0apps\autosocial\.env.example" (
        echo [WARNING] apps\autosocial\.env not found. Copying from .env.example...
        copy "%~dp0apps\autosocial\.env.example" "%~dp0apps\autosocial\.env" >nul
    )
)

echo [INFO] Starting AI Media Studio ^(http://localhost:4000^)...
start "AI Media Studio (Port 4000)" /D "%~dp0apps\media-studio" cmd /k npm start

echo [INFO] Starting AutoSocial AI ^(http://localhost:3000^)...
start "AutoSocial AI (Port 3000)" /D "%~dp0apps\autosocial" cmd /k npm start

echo.
echo [INFO] Waiting briefly for servers to initialize...
timeout /t 4 /nobreak >nul

echo.
echo ============================================================
echo   Applications Launched!
echo ============================================================
echo.
echo   AI Media Studio:  http://localhost:4000
echo   AutoSocial AI:    http://localhost:3000
echo.
echo   - Open http://localhost:4000 in your browser for AI Media Studio.
echo   - Open http://localhost:3000 in your browser for AutoSocial AI.
echo   - Both servers will continue running in their own CMD windows.
echo   - To stop safely, run stop.bat or close those two windows.
echo.
pause
