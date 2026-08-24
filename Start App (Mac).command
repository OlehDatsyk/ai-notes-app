#!/usr/bin/env bash
# ============================================================
#  Start App (Mac).command
#  Beginner-friendly one-click launcher for the AI Notes App.
#  Double-click this file in Finder to set up (first run) and
#  start the app.
# ============================================================

# Move into the folder this script lives in, regardless of where
# it was double-clicked from.
cd "$(cd "$(dirname "$0")" && pwd)" || {
    echo "[ERROR] Could not find the project folder."
    read -n 1 -s -r -p "Press any key to close..."
    exit 1
}

echo "==========================================================="
echo "  AI Notes App - macOS Launcher (Was made by Oleh Datsyk)"
echo "==========================================================="
echo

fail() {
    echo
    echo "[ERROR] $1"
    echo
    read -n 1 -s -r -p "Press any key to close this window..."
    exit 1
}

# ------------------------------------------------------------
# 1. Check Python is installed
# ------------------------------------------------------------
echo "[1/6] Checking for Python..."
PYTHON_BIN=""
if command -v python3 >/dev/null 2>&1; then
    PYTHON_BIN="python3"
elif command -v python >/dev/null 2>&1; then
    PYTHON_BIN="python"
else
    fail "Python was not found on this computer.

Please install Python 3.10 or newer from:
https://www.python.org/downloads/

Then double-click this file again."
fi
PYVER=$("$PYTHON_BIN" --version 2>&1)
echo "      Found $PYVER"
echo

# ------------------------------------------------------------
# 2. Create virtual environment if it doesn't exist
# ------------------------------------------------------------
echo "[2/6] Checking for virtual environment..."
if [ ! -f "venv/bin/python" ]; then
    echo "      No virtual environment found. Creating one now..."
    "$PYTHON_BIN" -m venv venv || fail "Failed to create the virtual environment. See the message above."
    echo "      Virtual environment created successfully."
else
    echo "      Virtual environment already exists."
fi
echo

# ------------------------------------------------------------
# 3. Activate virtual environment
# ------------------------------------------------------------
echo "[3/6] Activating virtual environment..."
# shellcheck disable=SC1091
source "venv/bin/activate" || fail "Failed to activate the virtual environment."
echo "      Activated."
echo

# ------------------------------------------------------------
# 4. Install / verify dependencies
# ------------------------------------------------------------
echo "[4/6] Checking dependencies (this may take a minute on first run)..."
python -m pip install --upgrade pip --quiet || fail "Failed to upgrade pip. Check your internet connection."
python -m pip install -r requirements.txt --quiet || fail "Failed to install one or more required packages. Check your internet connection and try again."
echo "      Dependencies are up to date."
echo

# ------------------------------------------------------------
# 5. Verify .env file exists
# ------------------------------------------------------------
echo "[5/6] Checking for .env configuration file..."
if [ ! -f ".env" ]; then
    echo "      No .env file found. Creating a default one..."
    cat > ".env" << 'EOF'
APP_NAME=AI Notes App
APP_ENV=development
DEBUG=true
SECRET_KEY=change-this-to-a-long-random-string
DATABASE_URL=sqlite:///./notes.db
OPENAI_API_KEY=sk-your-openai-api-key-here
OPENAI_MODEL=gpt-4.1-mini
CORS_ORIGINS=http://localhost:8000,http://127.0.0.1:8000
RATE_LIMIT_PER_MINUTE=60
LOG_LEVEL=INFO
EOF
    echo "      Created a default .env file."
    echo "      NOTE: AI features will stay disabled until you add a real"
    echo "            OPENAI_API_KEY to the .env file. See INSTRUCTION.md."
else
    echo "      .env file found."
    if grep -q "OPENAI_API_KEY=sk-your-openai-api-key-here" ".env" 2>/dev/null; then
        echo "      NOTE: OPENAI_API_KEY is still the placeholder value -"
        echo "            AI features will be disabled until you set a real key."
    fi
fi
echo

# ------------------------------------------------------------
# 6. Launch the application
# ------------------------------------------------------------
echo "[6/6] Starting AI Notes App..."
echo
echo "============================================================"
echo "  The app will be available at: http://localhost:8000"
echo "  Press CTRL+C in this window to stop the app."
echo "============================================================"
echo

python main.py
APP_EXIT_CODE=$?

echo
echo "============================================================"
echo "  The application has stopped."
if [ $APP_EXIT_CODE -ne 0 ]; then
    echo "  It looks like it exited with an error - scroll up to read"
    echo "  the messages above, or check INSTRUCTION.md's Troubleshooting"
    echo "  section."
fi
echo "============================================================"
read -n 1 -s -r -p "Press any key to close this window..."
