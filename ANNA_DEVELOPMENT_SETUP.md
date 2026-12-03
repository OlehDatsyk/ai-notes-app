# Running AI Notes as an Anna App on your computer

This guide is for beginners. It explains how to run, test and publish the
Anna version of AI Notes (the `anna-app/` folder). The original web app
(FastAPI, `main.py`) is not affected: see [README.md](README.md) for that.

> **Where things live**
>
> | Folder / file | What it is |
> |---|---|
> | `anna-app/bundle/` | The app itself: HTML, CSS and JavaScript that Anna shows in a window. This is the only part users receive. |
> | `anna-app/manifest.json` | Tells Anna how to open the window (name, sizes, icon). |
> | `anna-app/app.json` | The Store listing: name, tagline, description, logo. |
> | `anna-app/fixtures/` | Fake ("mock") AI answers for testing without spending AI quota. |
> | `anna-app/tests/` | Automated tests. |
> | `services/ai_service.py` | The AI prompts, shared with the web app. |
> | `scripts/export_anna_prompts.py` | Copies those prompts into `anna-app/bundle/prompts.json`. |

> **Backend and frontend: what runs where**
>
> The Anna app has **no separate backend to start**. Its frontend is the
> `bundle/` folder, and its "backend" is Anna itself: notes are saved with
> Anna's per-user storage (`anna.storage`) and AI runs through Anna's model
> service (`anna.llm.complete`) on the user's own Anna AI quota. The local
> harness in step 4 plays the role of Anna on your computer.
>
> The FastAPI backend (`main.py`) is the separate web version. The Anna app
> deliberately does **not** call it: the backend has no user accounts, and
> Anna gives third-party servers no documented way to verify which Anna user
> is calling, so connecting them would expose every user's notes to everyone
> (details in [ANNA_INTEGRATION_AUDIT.md](ANNA_INTEGRATION_AUDIT.md) §8). To
> run the web version anyway: `uvicorn main:app --reload` from the project
> root, then open <http://127.0.0.1:8000> (see [README.md](README.md)).

---

## 1. Install the tools (once)

You need three things. Check each one in a terminal (PowerShell on Windows).

1. **Node.js 22 or newer** (the Anna CLI refuses older versions).

   ```powershell
   node -v
   ```

   If it prints `v22…` or higher you are fine. Otherwise install the LTS
   version from <https://nodejs.org>.

2. **uv** (runs the small Python helper the Anna CLI uses for local testing).

   ```powershell
   uv --version
   ```

   If the command is not found, install it with `pip install uv` (Python
   3.10+ is required). On this PC uv lives in
   `C:\Users\rader\AppData\Roaming\Python\Python312\Scripts`, which is not on
   `PATH`. Either add that folder to your user `PATH` (Windows Settings →
   "Edit environment variables for your account"), or run this in each new
   terminal before `npm run dev`:

   ```powershell
   $env:PATH = "C:\Users\rader\AppData\Roaming\Python\Python312\Scripts;$env:PATH"
   ```

3. **Python 3.10+**: only needed if you change the AI prompts (step 6).

The Anna desktop application on this PC (Anna 1.1.0-beta.58, portable
build in `Downloads\Anna-1.1.0-beta.58-windows-x86_64`) is the end-user
Anna agent. It contains no developer tools, so it is not needed for
anything in this guide. All development uses the official `anna-app` CLI
below.

## 2. Install the project's packages (once)

```powershell
cd "C:\Users\rader\OneDrive\Desktop\For GitHub\Stage 9\ai-notes-app\anna-app"
```

```powershell
npm install
```

This installs the official Anna CLI (`@anna-ai/cli`, pinned to 0.1.71) and
the test runner into `anna-app/node_modules/`. That folder is ignored by git.

## 3. Check and test (no account needed)

```powershell
npm run validate
```

Checks `manifest.json` and the bundle with the same rules Anna uses on
upload. Expected: `✓ validate passed`.

```powershell
npm test
```

Runs the automated tests for note storage, version history and the AI
workflow, using Anna's official test harness. Expected: all tests pass.

## 4. Run the app locally with fake AI (no account, no quota)

```powershell
npm run dev
```

Wait for `✓ dashboard http://localhost:5180/`, then open
<http://localhost:5180/> in your browser. You see a "mock dashboard" with
the AI Notes window inside it. The first start downloads a few Python
packages and takes about a minute.

* `npm run dev` gives canned answers for **Summarise**.
* `npm run dev:organise` gives canned answers for **Suggest organisation**.
* `npm run dev:study` gives canned answers for **Study materials**.
* `npm run dev:translate` gives canned answers for **Translate…** (the
  "translation" is a placeholder text, whatever language you choose).
* The CLI can only serve one canned answer per fixture file, so there is
  one file per action.
* Canned answers are clearly marked `[MOCK RESPONSE - not real AI]`. Never
  use them in screenshots for the Store.

Things to know about the local harness:

* Notes are kept in memory for the current window only. Reloading the page
  opens a new window with empty storage. Click **Add 3 example notes** to get
  test data quickly.
* Editing a file in `bundle/` reloads the app automatically and keeps the
  notes.
* The right-hand "RPC log" shows every call the app makes to Anna
  (`storage.*`, `llm.complete`). Use it to check that nothing unexpected
  is sent.
* To test the "AI unavailable" error screen, run
  `npx anna-app dev --no-llm`.
* To stop the server, press `Ctrl + C` in the terminal.

## 5. Run the app locally with real AI (needs your Anna account)

Real AI uses **your own Anna AI quota**, like a real user would. Only do
this for real testing.

1. Sign in once (opens a browser page where you approve the device):

   ```powershell
   npx anna-app login --host https://anna.partners
   ```

   The CLI stores a personal access token in
   `%USERPROFILE%\.config\anna\credentials.json`. It is outside the project,
   so it can never be committed. Check with `npx anna-app whoami`.

2. Start the harness without mock answers:

   ```powershell
   npm run dev:real
   ```

   The first run registers a development copy of the app (slug `ai-notes`)
   in your developer account so the AI usage can be attributed. Always keep
   `--slug ai-notes` (the npm scripts do): without it the CLI uses the folder
   name and registers a second, unwanted draft app called `anna-app`.

3. To also test against real Anna storage instead of the in-memory one:
   `npx anna-app dev --slug ai-notes --storage aps`.

## 6. Changing the AI prompts

The prompts live in `services/ai_service.py` so the web app and the Anna
app stay in sync. After changing them, regenerate the bundle copy from the
project root:

```powershell
cd "C:\Users\rader\OneDrive\Desktop\For GitHub\Stage 9\ai-notes-app"
```

```powershell
python scripts/export_anna_prompts.py
```

```powershell
python -m pytest
```

`tests/test_anna_prompts.py` fails if `prompts.json` is out of date, so a
forgotten export is caught.

## 7. Publishing to Anna (owner only)

All of these talk to the Anna Developer Console with your account. Run them
from `anna-app/` after `anna-app login`.

| Step | Command | What it does |
|---|---|---|
| Upload a working draft | `npx anna-app apps push` | Uploads the bundle as the `0.0.0-draft` version. Nothing is public. |
| Update the Store listing | `npx anna-app apps sync-meta` | Sends name, tagline, description and logo from `app.json`. |
| Check status | `npx anna-app apps status` | Shows the app state (DRAFT, PENDING_REVIEW, …). |
| Freeze a version | `npx anna-app apps cut 1.0.0` | Turns the draft into an immutable version `1.0.0`. |
| Ask for review | `npx anna-app apps submit-review` | Sends the app to Anna's reviewers. **Only when it is really finished.** |

Before submitting, add real screenshots (taken with real AI, not mock
answers) in the Developer Console, and fill in the support and privacy
URLs there if you have them. See
[ANNA_PLATFORM_INTEGRATION_GUIDE.md](ANNA_PLATFORM_INTEGRATION_GUIDE.md) §9
for the full lifecycle.

## 8. Troubleshooting

| Problem | Fix |
|---|---|
| `uvx: command not found` / bridge never becomes ready | uv is not on `PATH`; see step 1.2. |
| `port 5180 already in use` | An old harness is still running. Close its terminal, or use `npx anna-app dev --port 5181`. |
| "AI Notes runs inside Anna. Open it from your Anna dashboard…" message | You opened `bundle/index.html` directly. Use `npm run dev` and <http://localhost:5180/>. |
| "AI is not available in this environment" | You started with `--no-llm`, or you are not logged in for real AI. |
| An action shows another action's answer, or "missing some fields" | You started the wrong mock. Each action has its own script: `dev` (Summarise), `dev:organise`, `dev:study`, `dev:translate`. |
| `prompts.json is out of date` test failure | Run `python scripts/export_anna_prompts.py`. |
