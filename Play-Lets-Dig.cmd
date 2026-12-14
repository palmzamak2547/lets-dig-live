@echo off
setlocal
cd /d "%~dp0"
if not exist "package.json" if exist "..\package.json" cd ..
if not exist "server\start.ts" (
  echo Keep this launcher beside the Let's Dig source.
  pause
  exit /b 1
)
if not exist "node_modules\tsx\package.json" (
  echo Installing the dependencies for the first play...
  call npm ci --include=dev
  if errorlevel 1 (
    pause
    exit /b 1
  )
)
set "ELEVEN_DAILY_CAP=0"
set "LETSDIG_OFFLINE=1"
set "PORT=4317"
echo When Stage is ready, open http://127.0.0.1:4317/ in Chrome.
echo Press Space four times. Use L to switch languages. Press Ctrl+C here to stop.
call npm run stage
if errorlevel 1 pause
