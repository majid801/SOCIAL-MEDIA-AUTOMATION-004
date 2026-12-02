@echo off
setlocal enabledelayedexpansion

echo ============================================================
echo   AI Media Studio + AutoSocial AI - Stop Servers
echo ============================================================
echo.
echo [INFO] Stopping ONLY AI Media Studio and AutoSocial AI processes...
echo.

REM 1. Safely stop Node.js processes listening on project ports (4000, 3000, 5173)
for %%p in (4000 3000 5173) do (
    for /f "tokens=5" %%a in ('netstat -aon 2^>nul ^| findstr /R ":%%p[ ] .*LISTENING"') do (
        if not "%%a"=="0" (
            for /f "tokens=1 delims=," %%n in ('tasklist /FI "PID eq %%a" /FO CSV /NH 2^>nul') do (
                set "PROC_NAME=%%~n"
                if /I "!PROC_NAME!"=="node.exe" (
                    echo [INFO] Stopping project node.exe process PID %%a on port %%p...
                    taskkill /PID %%a /T /F >nul 2>&1
                )
            )
        )
    )
)

REM 2. Close ONLY the launcher CMD windows opened by start.bat / dev.bat
taskkill /FI "WINDOWTITLE eq AI Media Studio*" /F >nul 2>&1
taskkill /FI "WINDOWTITLE eq AutoSocial AI*" /F >nul 2>&1

echo.
echo [OK] Project servers stopped. Unrelated applications were untouched.
echo.
pause
