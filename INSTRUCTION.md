# AI Notes App - Complete Beginner's Guide

Welcome! This guide assumes you have **never used** Python, Git, VS Code, a terminal, or an API before. Follow it top to bottom, in order, and don't skip steps. It will take about 20-30 minutes the first time.

---

## Table of Contents

- [AI Notes App - Complete Beginner's Guide](#ai-notes-app---complete-beginners-guide)
  - [Table of Contents](#table-of-contents)
  - [1. What You're Installing (and Why)](#1-what-youre-installing-and-why)
  - [2. Installing Python](#2-installing-python)
  - [3. Installing Git](#3-installing-git)
  - [4. Installing Visual Studio Code](#4-installing-visual-studio-code)
  - [5. Required VS Code Extensions](#5-required-vs-code-extensions)
  - [6. Opening the Project](#6-opening-the-project)
  - [7. Creating a Virtual Environment](#7-creating-a-virtual-environment)
  - [8. Activating the Virtual Environment](#8-activating-the-virtual-environment)
  - [9. Installing Dependencies](#9-installing-dependencies)
  - [10. Creating the `.env` File](#10-creating-the-env-file)
  - [11. Configuring Your OpenAI API Key](#11-configuring-your-openai-api-key)
  - [12. Running the Application](#12-running-the-application)
    - [Option A - Double-click startup script (easiest)](#option-a---double-click-startup-script-easiest)
    - [Option B - Manual (from the terminal)](#option-b---manual-from-the-terminal)
    - [Opening the app](#opening-the-app)
  - [13. Testing the Application](#13-testing-the-application)
  - [14. Using Every Feature](#14-using-every-feature)
  - [15. Troubleshooting](#15-troubleshooting)
  - [16. FAQ](#16-faq)
  - [17. Common Mistakes](#17-common-mistakes)
  - [18. Security Recommendations](#18-security-recommendations)
  - [19. Next Learning Steps](#19-next-learning-steps)

---

## 1. What You're Installing (and Why)

| Tool                             | What it is                                                | Why you need it                                                                                                       |
| -------------------------------- | --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| **Python**                       | The programming language this app is written in           | The app literally cannot run without it                                                                               |
| **Git**                          | A tool for downloading and tracking changes to code       | Used to download (clone) the project                                                                                  |
| **Visual Studio Code (VS Code)** | A code editor                                             | Where you'll open and look at the project files                                                                       |
| **A virtual environment**        | An isolated, private copy of Python just for this project | Keeps this project's packages separate from every other Python project on your computer                               |
| **OpenAI API key**               | A password that lets the app talk to OpenAI's AI models   | Powers the "AI Assistant" features (summarize, rewrite, flashcards, etc.) - the rest of the app works fine without it |

---

## 2. Installing Python

1. Go to **https://www.python.org/downloads/** in your web browser.
2. Click the big yellow **"Download Python 3.x.x"** button (make sure it's **3.10 or newer** - this project requires it).
3. Run the installer you downloaded.
4. **On Windows:** On the very first installer screen, check the box at the bottom that says **"Add python.exe to PATH"** before clicking Install. This step is critical - if you skip it, your terminal won't be able to find Python later.
5. **On macOS:** Just run the installer and click through the default prompts (Continue -> Continue -> Agree -> Install).
6. When installation finishes, verify it worked:
   - **Windows:** Press the Windows key, type `cmd`, press Enter to open Command Prompt, then type:
     ```
     python --version
     ```
   - **macOS:** Open **Terminal** (press Cmd+Space, type "Terminal", press Enter), then type:
     ```
     python3 --version
     ```
   You should see something like `Python 3.12.3`. If you see an error instead, see [Troubleshooting](#15-troubleshooting).

---

## 3. Installing Git

1. Go to **https://git-scm.com/downloads**.
2. Download the installer for your operating system.
3. Run it and click **Next** through every screen, keeping the default options selected - the defaults are fine for this project.
4. Verify it worked by opening a terminal (Command Prompt on Windows, Terminal on macOS) and typing:
   ```
   git --version
   ```
   You should see something like `git version 2.44.0`.

> **Note:** If you already have the project as a downloaded ZIP file (rather than needing to clone it from GitHub), you can technically skip Git. But it's still recommended so you can track your own changes later.

---

## 4. Installing Visual Studio Code

1. Go to **https://code.visualstudio.com/**.
2. Click **Download** for your operating system.
3. Run the installer, accepting all default options.
4. Open VS Code once to confirm it launches.

---

## 5. Required VS Code Extensions

Extensions add features to VS Code. Install these:

1. Open VS Code.
2. Click the **Extensions** icon in the left sidebar (it looks like four squares, one detached).
3. Search for and click **Install** on each of these:
   - **Python** (by Microsoft) - adds Python language support, debugging, and lets VS Code find your virtual environment.
   - **Pylance** (by Microsoft) - usually installs automatically with the Python extension; gives better autocomplete and error-checking.
   - **SQLite Viewer** (by Florian Klampfer, or similar) - optional, lets you visually browse the `notes.db` database file if you're curious what's inside it.

---

## 6. Opening the Project

1. If you downloaded a ZIP file, right-click it and choose **Extract All** (Windows) or double-click it (macOS) to unzip it into a folder.
2. Open VS Code.
3. Go to **File -> Open Folder...** (macOS: **File -> Open...**).
4. Navigate to and select the `ai-notes-app` folder (the one containing `main.py`, `requirements.txt`, etc.).
5. Click **Select Folder** / **Open**.
6. You should now see the project's files listed in the sidebar on the left (`main.py`, `routers/`, `static/`, and so on).

---

## 7. Creating a Virtual Environment

A virtual environment is a private, isolated copy of Python just for this project, so its packages don't clash with anything else on your computer.

1. In VS Code, open a terminal: **Terminal -> New Terminal** (top menu bar).
2. Make sure the terminal's current folder is your project folder (it should say something like `...\ai-notes-app>` or `.../ai-notes-app %`).
3. Type the following command and press Enter:

   **Windows:**
   ```
   python -m venv venv
   ```

   **macOS:**
   ```
   python3 -m venv venv
   ```

4. Wait a few seconds. This creates a new folder called `venv` inside your project - that's your private Python copy. You'll never need to open or edit that folder directly.

---

## 8. Activating the Virtual Environment

"Activating" tells your terminal "use the private Python copy in `venv`, not the one installed system-wide."

**Windows (Command Prompt):**
```
venv\Scripts\activate
```

**Windows (PowerShell):**
```
venv\Scripts\Activate.ps1
```
> If PowerShell shows a red "running scripts is disabled" error, see [Troubleshooting](#15-troubleshooting).

**macOS (Terminal):**
```
source venv/bin/activate
```

When it worked, you'll see `(venv)` appear at the start of your terminal prompt line. **You need to do this activation step every time you open a new terminal to work on this project.**

---

## 9. Installing Dependencies

With your virtual environment activated (you should see `(venv)` in the prompt), install everything the project needs in one command:

```
pip install -r requirements.txt
```

This will take anywhere from 30 seconds to a few minutes depending on your internet connection - it's downloading FastAPI, SQLAlchemy, the OpenAI library, and everything else this app is built on.

When it finishes without red error text, you're done with this step.

---

## 10. Creating the `.env` File

The `.env` file holds your personal settings and secret keys, kept separate from the code so they're never accidentally shared or uploaded.

Good news: **this project's `.env` file is already present** with safe placeholder values, so you likely don't need to create one from scratch. Just open it in VS Code (click `.env` in the sidebar - if you don't see it, VS Code may be hiding dotfiles; see [Troubleshooting](#15-troubleshooting)) and review its contents.

If it's ever missing, create it yourself:
1. Right-click the project folder in VS Code's sidebar -> **New File**.
2. Name it exactly `.env` (with the leading dot, no other extension).
3. Paste in:
   ```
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
   ```
4. Save the file (Ctrl+S / Cmd+S).

---

## 11. Configuring Your OpenAI API Key

This step is **optional** - the app runs fine without it, except the "AI Assistant" features (summarize, rewrite, flashcards, etc.) will show a friendly "not configured" message instead of working.

1. Go to **https://platform.openai.com/** and sign up or log in.
2. Go to **API Keys** in your account settings and click **Create new secret key**.
3. Copy the key (it starts with `sk-`). You will only see it once - save it somewhere safe.
4. Open your `.env` file in VS Code.
5. Find the line:
   ```
   OPENAI_API_KEY=sk-your-openai-api-key-here
   ```
6. Replace `sk-your-openai-api-key-here` with your real key, so it looks like:
   ```
   OPENAI_API_KEY=sk-abc123...yourrealkey
   ```
7. Save the file.

> ⚠️ **Never share this key or commit it to GitHub.** See [Security Recommendations](#18-security-recommendations).

---

## 12. Running the Application

You have two options:

### Option A - Double-click startup script (easiest)
- **Windows:** Double-click `Start App.bat` in the project folder.
- **macOS:** Double-click `Start App (Mac).command` in the project folder. (See the Troubleshooting section if macOS blocks it the first time - this is a normal macOS security prompt for downloaded scripts.)

The script handles everything (checking Python, creating/activating the virtual environment, installing dependencies, and launching the app) automatically.

### Option B - Manual (from the terminal)
1. Make sure your virtual environment is activated (`(venv)` visible in the prompt - see [Step 8](#8-activating-the-virtual-environment)).
2. Run:
   ```
   python main.py
   ```
3. You'll see log lines appear, ending with something like:
   ```
   Uvicorn running on http://0.0.0.0:8000
   ```

### Opening the app
Open your web browser and go to:
```
http://localhost:8000
```
You should see the AI Notes App interface.

To stop the app, go back to the terminal window and press **Ctrl+C**.

---

## 13. Testing the Application

The project ships with an automated test suite. To run it:

1. Activate your virtual environment (Step 8).
2. Run:
   ```
   pytest
   ```
3. You should see a series of dots and a final line like `7 passed` in green. If you see red `F` characters or `FAILED`, something's misconfigured - see [Troubleshooting](#15-troubleshooting).

You can also test manually through your browser:
- Visit `http://localhost:8000/docs` for an interactive API playground (auto-generated by FastAPI) where you can try every endpoint directly.
- Visit `http://localhost:8000/api/health` - it should return `{"status":"ok", ...}` if the app and database are working.

---

## 14. Using Every Feature

Once the app is running at `http://localhost:8000`:

- **Create a note:** Click the "New Note" / "+" button on the home page.
- **Organize with folders:** Use the sidebar to create folders and drag/assign notes into them.
- **Tag notes:** Add free-form tags while editing a note for cross-folder organization.
- **Favorite a note:** Click the star/heart icon to pin it to your Favorites list.
- **Archive a note:** Move a note out of your active list without deleting it.
- **Trash / restore a note:** Deleting a note moves it to Trash (soft-delete); you can restore it or permanently delete it from there.
- **Search:** Use the search bar to full-text search titles and content, with filters for folder, tag, and favorite status.
- **Revision history:** Open a note's history panel to see every past version and roll back if needed.
- **AI Assistant** (requires an OpenAI key - see Step 11): While editing a note, open the AI panel and choose an action:
  - **Summarize** - condense the note
  - **Improve Writing / Fix Grammar / Rewrite / Expand / Shorten** - text transformations
  - **Translate** - translate to another language
  - **Action Items / Key Points / Meeting Notes / Study Notes / Flashcards / Quiz** - turn raw notes into structured, study/work-ready output
- **Settings page:** Visit `http://localhost:8000/settings` for app-level preferences and stats.

---

## 15. Troubleshooting

**`'python' is not recognized as an internal or external command` (Windows)**
Python wasn't added to your PATH during install. Reinstall Python and make sure to check **"Add python.exe to PATH"** on the first installer screen.

**`command not found: python3` (macOS)**
Try `python` instead of `python3`, or reinstall Python from python.org (not from the App Store).

**PowerShell: "running scripts is disabled on this system"**
Run this once in PowerShell (as your normal user, not admin) to allow local scripts:
```
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
```
Then try activating the virtual environment again.

**macOS: "Start App (Mac).command cannot be opened because it is from an unidentified developer"**
Right-click the file -> **Open** -> click **Open** again in the dialog that appears. You only need to do this once.

**`ModuleNotFoundError: No module named 'fastapi'` (or similar) when running the app**
Your virtual environment isn't activated, or dependencies weren't installed. Repeat [Step 8](#8-activating-the-virtual-environment) then [Step 9](#9-installing-dependencies).

**The app starts but AI features return "AI features are not configured"**
Your `OPENAI_API_KEY` in `.env` is still the placeholder value. See [Step 11](#11-configuring-your-openai-api-key).

**Port 8000 is already in use**
Another program (or a previous run of this app you forgot to stop) is using port 8000. Either close that program, or find and stop the old process, then try again.

**I don't see the `.env` file in VS Code's sidebar**
Files starting with a dot are sometimes hidden. In VS Code: **File -> Preferences -> Settings**, search for `files.exclude`, and make sure `.env` / `**/.env` isn't listed there.

**`pytest` fails with database errors**
Make sure you're running `pytest` from the project's root folder (the one containing `main.py`), not from inside a subfolder.

---

## 16. FAQ

**Do I need to know how to code to use this app?**
No - once it's running, it's a normal web app you use in your browser. You only need the terminal for the one-time setup.

**Do I have to pay for anything?**
Python, Git, VS Code, and the app itself are all free. The only optional cost is OpenAI API usage if you enable the AI features - OpenAI charges per request based on your usage, typically fractions of a cent per note action for a small model.

**Can I use this without an OpenAI key?**
Yes. Every core note-taking feature (create, edit, organize, search, history) works with no key at all. Only the AI Assistant panel requires one.

**Where is my data stored?**
Locally, in a file called `notes.db` in the project folder, using SQLite. Nothing is uploaded anywhere except the specific note text you explicitly send to an AI action (and only then, only to OpenAI).

**Can multiple people use this at once?**
It's designed as a single-user, local app with no login system. See [Security Recommendations](#18-security-recommendations) before exposing it beyond your own machine.

**How do I stop the app?**
Press **Ctrl+C** in the terminal window where it's running.

---

## 17. Common Mistakes

- **Forgetting to activate the virtual environment** before running `pip install` or `python main.py` - you'll get "module not found" errors. Always check for `(venv)` in your prompt first.
- **Editing the `.env` file and forgetting to save it.**
- **Closing the terminal window** thinking that "stops" the app cleanly - always use Ctrl+C instead when possible.
- **Committing `.env` to GitHub** - it's gitignored by default in this project specifically to prevent this; don't force-add it.
- **Running `pip install` outside the project's virtual environment**, which installs packages globally and can cause version conflicts across unrelated projects on your computer.
- **Using an old Python version** - this project requires Python 3.10+ due to modern type-hint syntax used throughout.

---

## 18. Security Recommendations

- **Never commit your real `.env` file or OpenAI API key to GitHub or any public place.** The project's `.gitignore` already excludes `.env` - leave that as-is.
- **Don't expose this app to the public internet as-is.** It has no login system - anyone who can reach it can read, edit, and delete every note, and can consume your OpenAI quota. If you want remote access, put it behind your own authentication (e.g., a reverse proxy with a login page) first.
- **Rotate your OpenAI key immediately if you ever accidentally share it or push it to a public repo** - go to platform.openai.com and revoke/regenerate it.
- **Keep `DEBUG=false` and set a real `APP_ENV`** if you ever run this somewhere other than your own computer for personal use.
- **Back up `notes.db` periodically** if your notes matter to you - it's just a single file you can copy elsewhere.

---

## 19. Next Learning Steps

If this is your first time working with a project like this and you want to go deeper:

1. **Python basics** - freeCodeCamp's or Python.org's official beginner tutorials.
2. **What is an API?** - search "REST API explained for beginners" to understand what `routers/` and `/docs` are doing.
3. **FastAPI's own tutorial** - https://fastapi.tiangolo.com/tutorial/ - this project is a great real-world example to compare against as you learn.
4. **Git basics** - learn `git add`, `git commit`, and `git push` so you can save your own changes and eventually publish your own fork on GitHub.
5. **SQL basics** - since this app uses a real relational database (SQLite/PostgreSQL), understanding basic SQL will help you make sense of `models.py` and `crud.py`.

Take it one concept at a time - you don't need to master all of this before using or exploring the app.
