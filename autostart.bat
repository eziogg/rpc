@echo off
cd /d "%~dp0"
start "" /min node "%~dp0dist\app.js"
