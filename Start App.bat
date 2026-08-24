@echo off
REM ============================================================
REM  Start App.bat
REM  Beginner-friendly one-click launcher for the AI Notes App.
REM  Double-click this file to set up (first run) and start the app.
REM ============================================================

setlocal enabledelayedexpansion
title AI Notes App - Launcher
cd /d "%~dp0"

echo =============================================================
echo   AI Notes App - Windows Launcher (Was made by Oleh Datsyk)
echo =============================================================
echo.

REM ------------------------------------------------------------
REM 1. Check Python is installed
REM ------------------------------------------------------------
echo [1/6] Checking for Python...
where python >nul 2>nul
if errorlevel 1 (
    echo.
    echo [ERROR] Python was not found on this computer, or it is not
    echo         added to your PATH.
    echo.
    echo         Please install Python 3.10 or newer from:
    echo         https://www.python.org/downloads/
    echo.
    echo         IMPORTANT: On the first installer screen, check the box
    echo         that says "Add python.exe to PATH" before installing.
    echo.
    pause
    exit /b 1
)
for /f "tokens=2" %%v in ('python --version 2^>^&1') do set PYVER=%%v
echo       Found Python %PYVER%
echo.

REM ------------------------------------------------------------
REM 2. Create virtual environment if it doesn't exist
REM ------------------------------------------------------------
echo [2/6] Checking for virtual environment...
if not exist "venv\Scripts\python.exe" (
    echo       No virtual environment found. Creating one now...
    python -m venv venv
    if errorlevel 1 (
        echo.
        echo [ERROR] Failed to create the virtual environment.
        echo         See the error message above for details.
        echo.
        pause
        exit /b 1
    )
    echo       Virtual environment created successfully.
) else (
    echo       Virtual environment already exists.
)
echo.

REM ------------------------------------------------------------
REM 3. Activate virtual environment
REM ------------------------------------------------------------
echo [3/6] Activating virtual environment...
call "venv\Scripts\activate.bat"
if errorlevel 1 (
    echo.
    echo [ERROR] Failed to activate the virtual environment.
    echo.
    pause
    exit /b 1
)
echo       Activated.
echo.

REM ------------------------------------------------------------
REM 4. Install / verify dependencies
REM ------------------------------------------------------------
echo [4/6] Checking dependencies (this may take a minute on first run)...
python -m pip install --upgrade pip --quiet
python -m pip install -r requirements.txt --quiet
if errorlevel 1 (
    echo.
    echo [ERROR] Failed to install one or more required packages.
    echo         Check your internet connection and the error text above.
    echo.
    pause
    exit /b 1
)
echo       Dependencies are up to date.
echo.

REM ------------------------------------------------------------
REM 5. Verify .env file exists
REM ------------------------------------------------------------
echo [5/6] Checking for .env configuration file...
if not exist ".env" (
    echo       No .env file found. Creating a default one...
    (
        echo APP_NAME=AI Notes App
        echo APP_ENV=development
        echo DEBUG=true
        echo SECRET_KEY=change-this-to-a-long-random-string
        echo DATABASE_URL=sqlite:///./notes.db
        echo OPENAI_API_KEY=sk-your-openai-api-key-here
        echo OPENAI_MODEL=gpt-4.1-mini
        echo CORS_ORIGINS=http://localhost:8000,http://127.0.0.1:8000
        echo RATE_LIMIT_PER_MINUTE=60
        echo LOG_LEVEL=INFO
    ) > ".env"
    echo       Created a default .env file.
    echo       NOTE: AI features will stay disabled until you add a real
    echo             OPENAI_API_KEY to the .env file. See INSTRUCTION.md.
) else (
    echo       .env file found.
    findstr /C:"OPENAI_API_KEY=sk-your-openai-api-key-here" ".env" >nul 2>nul
    if not errorlevel 1 (
        echo       NOTE: OPENAI_API_KEY is still the placeholder value -
        echo             AI features will be disabled until you set a real key.
    )
)
echo.

REM ------------------------------------------------------------
REM 6. Launch the application
REM ------------------------------------------------------------
echo [6/6] Starting AI Notes App...
echo.
echo ============================================================
echo   The app will be available at: http://localhost:8000
echo   Press CTRL+C in this window to stop the app.
echo ============================================================
echo.

python main.py

REM If the app exits/crashes, keep the window open so the user can
REM read any error messages instead of the window vanishing instantly.
echo.
echo ============================================================
echo   The application has stopped.
if errorlevel 1 (
    echo   It looks like it exited with an error - scroll up to read
    echo   the messages above, or check INSTRUCTION.md's Troubleshooting
    echo   section.
)
echo ============================================================
pause
