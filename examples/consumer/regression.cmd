@echo off
rem Every test of this project: double-click to run (the same as npm run regression).
cd /d "%~dp0"
call npm run regression
pause
