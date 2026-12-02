# Anna Integration Audit — AI Notes App

**Date:** 2 December 2026
**Scope:** The existing `ai-notes-app` repository (local copy in
`Desktop/For GitHub/Stage 9/ai-notes-app`, identical to
`github.com/OlehDatsyk/ai-notes-app` at commit `629d36e`) and what it takes
to ship it as an Anna App.

This audit was written **before** any code was changed. Every statement
below comes from reading the source code, running the test suite, or
calling the live deployment. Nothing is assumed.

---

## 1. Existing architecture

| Layer | What the code actually uses | Where |
|---|---|---|
| Language | Python 3.12 (`.python-version`) | — |
| Web framework | FastAPI 0.115 + Uvicorn | `main.py` |
| Server-rendered shell | Jinja2 templates (3 pages) | `templates/` |
| Frontend | Vanilla HTML/CSS/JavaScript, no build step | `static/js`, `static/css` |
| Database | SQLite by default (WAL mode), PostgreSQL supported via `DATABASE_URL` | `database.py`, `config.py` |
| ORM / migrations | SQLAlchemy 2.x typed models, Alembic (`0001_initial_schema`) | `models.py`, `alembic/` |
| Validation | Pydantic v2 schemas | `schemas.py` |
| Data access | Repository pattern | `crud.py` |
| Business logic | Service layer | `services/*.py` |
| AI provider | **OpenAI Responses API** (`openai==1.58.1`, model `gpt-4.1-mini`) with JSON-schema structured output, streaming (SSE) and one function-calling tool | `services/ai_service.py`, `routers/ai.py` |
| Rate limiting | In-memory sliding window per client IP (AI routes only) | `dependencies.py` |
| Logging | Structured loggers (app/db/ai/error/perf) | `logging_config.py` |
| Tests | pytest + FastAPI `TestClient`, in-memory SQLite | `tests/` (32 tests) |
| Deployment | Render web service — `https://ai-notes-app-ror5.onrender.com` (set as the GitHub repo homepage) | not in repo (configured on Render) |

Request flow: `routers/*` (HTTP) → `services/*` (logic) → `crud.py`
(queries) → `models.py` → SQLite/PostgreSQL.

### Data model

`Folder 1→N Note`, `Note M→N Tag`, `Note 1→N History`,
`Note 1→0..1 Favorite`. `History` is an append-only snapshot table: every
create/edit/duplicate writes a row with the title and content at that
moment, and an AI rewrite writes a row labelled `AI action: <name>`.

## 2. Existing functionality

| Feature | Status | Notes |
|---|---|---|
| Create / read / update / soft-delete / restore / hard-delete notes | Works (tested) | |
| Duplicate, archive, favourite | Works (tested) | |
| Folders (CRUD) | Works, **with a data-loss bug** | See §6.1 |
| Tags (many-to-many, auto-created) | Works (tested) | |
| Search, filter (folder/tag/favourite/status), sort, paginate | Works (tested) | |
| Version history — browse | Works | `GET /api/notes/{id}/history` |
| Version history — restore | Client-side only | `editor.js` loads an old snapshot into the editor; saving it creates a new history row. No server "restore" endpoint |
| AI: summarize, improve, fix grammar, rewrite, expand, shorten, translate | Implemented | Free text, optional streaming |
| AI: action items, key points, meeting notes, study notes, flashcards, quiz | Implemented | Strict JSON schema output |
| AI applied to a note | Implemented | Editor always sends `note_id: null`, so AI output is **never** auto-saved; the user inserts/replaces manually |
| Multi-note selection | **Not implemented** | Every AI action works on one note's text |
| Organisation suggestions (titles/folders/tags) | **Not implemented** | |
| Light/dark theme, keyboard shortcuts, toasts, markdown preview | Works | |
| User accounts / authentication | **Not implemented** | README lists it under "Future Improvements" |

### Test baseline (before any change)

`pytest`: **31 passed, 1 failed**
(`test_delete_folder_sets_notes_folder_null`, the bug in §6.1).

### Live deployment check

`GET https://ai-notes-app-ror5.onrender.com/api/health` →
`{"status":"ok","database":true,"ai_configured":true,"version":"1.0.0","environment":"development"}`
after a **37 s** cold start (free-tier instance sleeping).

## 3. What the Anna platform requires (summary)

Full detail and sources are in
[ANNA_PLATFORM_INTEGRATION_GUIDE.md](ANNA_PLATFORM_INTEGRATION_GUIDE.md).
The facts that drive the design:

1. An Anna App with a UI is a **static bundle** (HTML/JS/CSS) uploaded to
   Anna and run in a **sandboxed iframe** with a strict Content Security
   Policy. It talks to Anna only through the official SDK
   (`/static/anna-apps/_sdk/latest/index.js`). A FastAPI server-rendered
   frontend cannot run inside Anna as-is.
2. The SDK's Host API gives the iframe **`anna.llm.complete`** (AI on the
   *user's* Anna quota and chosen model) and **`anna.storage`** (Anna
   Persistent Storage, an app-scoped key/value store per user, values
   ≤ 64 KB).
3. Identity is handled by Anna: every call carries a short-lived window
   token bound to `(window, user, app, version)`. The app never sees a
   password or a user ID it could tamper with.
4. The documentation describes **no** mechanism for a third-party backend
   (such as the Render server) to verify which Anna user is calling it.
5. Anna's own guidance says to default to the Host API, and lists
   "calling OpenAI directly with your own key" as an anti-pattern: it
   bypasses the user's quota and model choice.
6. The Founding Builder Program counts users who use "an AI feature
   consuming Anna AI quota". Only `anna.llm.*` (or Executa sampling) does
   that; calls to OpenAI with the developer's key do not.

## 4. What can be reused

| Existing asset | Reuse in the Anna App |
|---|---|
| AI system prompts (`SYSTEM_PROMPTS`, `STRUCTURED_SYSTEM_PROMPTS`) and JSON schemas (`JSON_SCHEMAS`) | **Exported unchanged** from `services/ai_service.py` into `anna-app/bundle/prompts.json` by `scripts/export_anna_prompts.py`. A pytest guard fails if the two drift apart |
| Data model (note → title/content/folder/tags; append-only history with `change_type` / `change_summary`) | Mirrored field-for-field in the Anna storage layer, so the two stay conceptually identical |
| History semantics ("every content change writes a snapshot"; AI changes labelled `AI action: …`) | Same rule in the Anna app; restore also writes a snapshot first |
| Design system (paper/ink palette, forest-green accent, Lora/Inter/JetBrains Mono stacks, light/dark tokens) | Same CSS custom properties in the bundle; theme follows Anna's theme |
| `escapeHtml`, `renderMarkdown`, `timeAgo`, `debounce` helpers | Ported as ES modules (markdown links hardened, see §7) |
| Existing FastAPI backend, database, OpenAI integration, Render deployment | **Kept as the standalone web app, unchanged in behaviour** |

## 5. What needs modification / what is new

| Item | Type | Why |
|---|---|---|
| `anna-app/` project (manifest, listing metadata, bundle, tests) | New | The Anna App itself |
| `anna-app/bundle/notes-store.js` | New | Notes + history on Anna Persistent Storage (per-user, platform-isolated) |
| `anna-app/bundle/ai.js` | New | Calls `anna.llm.complete` with the exported prompts; validates JSON; timeout and error mapping |
| `anna-app/bundle/app.js` + `index.html` + `styles.css` | New | The select → process → review → confirm → save UI |
| `scripts/export_anna_prompts.py` + `tests/test_anna_prompts.py` | New | Single source of truth for prompts |
| `models.py` `Folder.notes` cascade | Bug fix | §6.1 |
| `.gitignore` | Update | Ignore `anna-app/node_modules`, CLI caches, Anna credentials |
| `.env.example` | Update | Document that the Anna App needs no server secrets |
| `README.md` | Update | Anna section + links to the four Anna documents |

## 6. Problems found in the existing project

### 6.1 Deleting a folder deletes its notes (data loss) — **fixed in this change**

`models.py` declares `Folder.notes` with `cascade="all, delete-orphan"`.
SQLAlchemy therefore deletes every note in the folder before the database's
`ON DELETE SET NULL` rule can run. The README and the existing test
(`test_delete_folder_sets_notes_folder_null`) both say notes must survive.
Fix: cascade `save-update, merge` so the ORM nulls `folder_id` instead.
No schema/migration change is needed (the foreign key is already
`SET NULL`).

### 6.2 No authentication on the web app — **documented, not changed**

Every `/api/*` endpoint is public. Anyone who knows the Render URL can
read, edit and permanently delete every note, and can spend the OpenAI
key's budget (limited only by 60 AI requests/minute per IP). This is
pre-existing and outside the Anna integration, but it is the main reason
the Anna App **must not** use this backend (see §8).

### 6.3 Production runs with development settings — **documented**

The live health check reports `environment: development`, so
`DEBUG=true` is likely set on Render. Recommended Render env vars:
`APP_ENV=production`, `DEBUG=false`, a real `SECRET_KEY`. On the free
tier SQLite lives on an ephemeral disk, so notes can be lost on redeploy;
PostgreSQL is the documented fix.

### 6.4 Repository hygiene — **documented, not changed without approval**

The repo tracks files that `.gitignore` already excludes: `notes.db`,
`notes.db-wal`, `notes.db-shm` (a real note database, public), `__pycache__/*.pyc`,
`logs/app.log`, and `ai-notes-app.zip` (a copy of the project). The `.env`
that was committed and later deleted held only the placeholder key
`sk-your-openai-api-key-here` (checked with values redacted) — **no real
secret was exposed**. Untracking these files is recommended; it is left
for the owner to approve because it removes files from the repository
tree.

### 6.5 Minor

* `renderMarkdown` turns `[x](javascript:…)` into a live link. Not
  reachable in the Anna iframe (CSP blocks it) but hardened in the ported
  helper.
* `@app.on_event("startup")` is deprecated in FastAPI (warning only).
* `README` screenshots are placeholders (`docs/screenshots/` is empty).

## 7. Security considerations

| Requirement | How the Anna App meets it |
|---|---|
| Don't trust frontend user IDs | The bundle never handles a user ID. Anna scopes `anna.storage` (`scope=app`) and `anna.llm` to the signed-in user from the host-verified window token |
| Verify authentication officially | Done by Anna's dispatcher (`decode_window_token`, 120 s JWT, audience `anna-app-window`) on every RPC |
| Users cannot read other users' notes | APS `app` scope is "shared across the same app **for one user**"; enforced by Anna, not by our code |
| No API keys / DB credentials in frontend | The bundle contains no secrets; AI goes through `anna.llm` on the user's quota |
| Validate incoming data | Note title/content length limits, 64 KB storage value check, JSON shape validation of every AI response before it is shown or saved |
| Don't commit `.env` | `.env` stays ignored; `.gitignore` extended for Anna CLI credentials |
| XSS | All note/AI text is inserted with `textContent` or through `escapeHtml`; markdown links limited to `http(s)`; Anna's CSP (`script-src 'self'`) as a second layer |
| Prompt injection from note text | Note text is passed as quoted data under a fixed instruction; AI output is shown for review and nothing is saved without an explicit click |

## 8. Compatibility problems and the decision taken

**Problem.** The task asks to reuse the existing backend, database and
OpenAI logic, *and* to verify Anna users securely and isolate their
notes. With the documentation available today these conflict:

* the backend has no users, so it cannot isolate anyone's notes;
* Anna documents no way for an external server to verify an Anna user;
* calling OpenAI with the developer key from inside Anna would bypass the
  user's quota, which Anna calls an anti-pattern and which does not count
  toward Qualified MAU.

Pointing the Anna App at the Render API would therefore have meant either
showing every Anna user everyone's notes, or inventing an authentication
scheme. The brief rules out both.

**Decision.** The Anna App is a **bundle-only UI app** (manifest
`schema: 4`, no Executa):

* **notes and version history** → Anna Persistent Storage (`anna.storage`, per-user);
* **AI** → `anna.llm.complete`, using the **same prompts and JSON schemas**
  as the web app, exported from `services/ai_service.py`;
* **existing web app** → kept and still deployable on Render, unchanged.

Consequence to know about: notes created in the Render web app and notes
created inside Anna are **separate** stores. A future "import from web
app" feature would first need user accounts on the web app (§6.2).

## 9. Integration plan (as executed)

1. Audit (this document) and platform research
   ([ANNA_PLATFORM_INTEGRATION_GUIDE.md](ANNA_PLATFORM_INTEGRATION_GUIDE.md)).
2. Fix §6.1; add the prompt export + drift test.
3. Build `anna-app/` from the official `anna-app init` template: storage
   layer, AI layer, UI for the six-step workflow.
4. Test: pytest (backend), vitest + the CLI's `mountBundle` harness
   (bundle logic), `anna-app validate --strict`, and `anna-app dev`
   in a browser (UI, end to end).
5. Developer Console: log in with the CLI, push the working draft, sync
   the listing, test inside Anna, cut version `1.0.0`. Submission for
   review only with the owner's explicit approval.
6. Docs ([ANNA_DEVELOPMENT_SETUP.md](ANNA_DEVELOPMENT_SETUP.md),
   [ANNA_INTEGRATION_TEST_REPORT.md](ANNA_INTEGRATION_TEST_REPORT.md)),
   commit, push.
