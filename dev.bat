@echo off
setlocal enabledelayedexpansion

echo ============================================================
echo   AI Media Studio - Development Mode (hot reload)
echo ============================================================
echo.

REM Ensure .env exists
if not exist "%~dp0.env" (
    if exist "%~dp0.env.example" (
        copy "%~dp0.env.example" "%~dp0.env" >nul
        echo [INFO] Created .env from template.
    )
)

echo [INFO] Starting AI Media Studio Backend ^(Port 4000^)...
start "AI Media Studio API (Port 4000)" /D "%~dp0" cmd /k npm run dev:server

echo [INFO] Starting AI Media Studio Frontend Vite HMR ^(Port 5173^)...
start "AI Media Studio UI (Port 5173)" /D "%~dp0" cmd /k npm run dev:client

timeout /t 4 /nobreak >nul

echo.
echo ============================================================
echo   Development servers launched!
echo ============================================================
echo.
echo   AI Media Studio UI ^(HMR^): http://localhost:5173
echo   AI Media Studio API:      http://localhost:4000
echo.
echo   Run stop.bat to stop both windows cleanly.
echo.
pause
