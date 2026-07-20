@echo off
cd /d "%~dp0"
if not exist "dist\app.js" (
    echo Building...
    call npm run build-app
)
echo Starting Google Antigravity Discord RPC...
start "" /min node "%~dp0dist\app.js"
echo Done. Check your Discord status.
pause
