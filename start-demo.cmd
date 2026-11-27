@echo off
setlocal
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo [CYBERSFX] Node.js is required.
  echo Install it from https://nodejs.org and run this file again.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo [CYBERSFX] First run: installing dependencies...
  call npm.cmd install --no-audit --no-fund
  if errorlevel 1 (
    echo [CYBERSFX] Dependency install failed.
    pause
    exit /b 1
  )
)

echo.
echo [CYBERSFX] Starting DEMO mode.
echo   - No backend required
echo   - No gcloud login required
echo   - AI requests automatically use the offline local generator
echo.
echo The browser will open at http://localhost:5173
echo Press Ctrl+C in this window to stop.
echo.

start "" /b powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep 4; Start-Process 'http://localhost:5173'"
call npm.cmd run demo --prefix frontend
pause
