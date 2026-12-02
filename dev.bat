@echo off
echo ============================================================
echo   AI Media Studio + AutoSocial AI - Development Mode
echo ============================================================
echo.
echo [INFO] Starting development servers ^(hot reload enabled^)...
echo.

REM Ensure .env files exist
if not exist "%~dp0apps\media-studio\.env" (
    if exist "%~dp0apps\media-studio\.env.example" (
        copy "%~dp0apps\media-studio\.env.example" "%~dp0apps\media-studio\.env" >nul
        echo [INFO] Created apps\media-studio\.env from template.
    )
)
if not exist "%~dp0apps\autosocial\.env" (
    if exist "%~dp0apps\autosocial\.env.example" (
        copy "%~dp0apps\autosocial\.env.example" "%~dp0apps\autosocial\.env" >nul
        echo [INFO] Created apps\autosocial\.env from template.
    )
)

echo [INFO] Starting AI Media Studio Backend ^(Port 4000^)...
start "AI Media Studio API (Port 4000)" /D "%~dp0apps\media-studio" cmd /k npm run dev:server

echo [INFO] Starting AI Media Studio Frontend Vite HMR ^(Port 5173^)...
start "AI Media Studio UI (Port 5173)" /D "%~dp0apps\media-studio" cmd /k npm run dev:client

echo [INFO] Starting AutoSocial AI Dev Server ^(Port 3000^)...
start "AutoSocial AI DEV (Port 3000)" /D "%~dp0apps\autosocial" cmd /k npm run dev

timeout /t 4 /nobreak >nul

echo.
echo ============================================================
echo   Development servers launched!
echo ============================================================
echo.
echo   AI Media Studio UI ^(HMR^): http://localhost:5173
echo   AI Media Studio API:      http://localhost:4000
echo   AutoSocial AI ^(UI + API^): http://localhost:3000
echo.
echo   Run stop.bat to stop all three windows cleanly.
echo.
pause
