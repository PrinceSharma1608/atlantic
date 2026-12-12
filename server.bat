@echo off
cd /d "%~dp0"

echo Running Django system checks...
python manage.py check
if errorlevel 1 (
    echo System checks failed. Server startup aborted.
    exit /b 1
)

echo Checking database connection...
python manage.py check --database default
if errorlevel 1 (
    echo Database checks failed. Server startup aborted.
    exit /b 1
)

echo Starting Atlantic server...
python manage.py runserver