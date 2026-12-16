@echo off
rem Build PlayBlocks and install it in this project: double-click to run (the same as npm run build).
cd /d "%~dp0"
call npm run build
pause
