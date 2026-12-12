@echo off
cd /d "%~dp0"
git add . && git commit -m "%~2" && git push origin main