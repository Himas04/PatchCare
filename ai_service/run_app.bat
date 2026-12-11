@echo off
cd /d "%~dp0"
echo Starting PathCare AI Web Dashboard...
"..\yolovenv\Scripts\python.exe" "src\app.py"
pause
