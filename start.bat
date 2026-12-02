@echo off
setlocal enabledelayedexpansion

echo ============================================================
echo   AI Media Studio - Startup
echo ============================================================
echo.

where node >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] Node.js is not installed or not on your PATH.
    pause
    exit /b 1
)

REM Check that builds exist
if not exist "%~dp0dist-server\index.mjs" (
    echo [ERROR] Backend build is missing.
    echo Run install.bat first, or run manually:
    echo   npm install ^&^& npm run build
    pause
    exit /b 1
)

if not exist "%~dp0dist\index.html" (
    echo [ERROR] Frontend build ^(dist\index.html^) is missing.
    echo Run install.bat first, or run: npm run build
    pause
    exit /b 1
)

REM Ensure .env exists
if not exist "%~dp0.env" (
    if exist "%~dp0.env.example" (
        echo [WARNING] .env not found. Copying from .env.example...
        copy "%~dp0.env.example" "%~dp0.env" >nul
    )
)

echo [INFO] Starting AI Media Studio ^(http://localhost:4000^)...
start "AI Media Studio (Port 4000)" /D "%~dp0" cmd /k npm start

echo.
echo [INFO] Waiting briefly for the server to initialize...
timeout /t 4 /nobreak >nul

echo.
echo ============================================================
echo   Application Launched!
echo ============================================================
echo.
echo   AI Media Studio:  http://localhost:4000
echo.
echo   Open http://localhost:4000 in your browser.
echo   The server runs in its own CMD window and keeps running.
echo   To stop safely, run stop.bat or close that window.
echo.
pause
