# AI Notes App

> **Live demo:** [ai-notes-app-ror5.onrender.com](https://ai-notes-app-ror5.onrender.com) · **Repository:** [OlehDatsyk/ai-notes-app](https://github.com/OlehDatsyk/ai-notes-app)
>
> Hosted on Render's free plan, so the first visit after a quiet spell can take up to a minute while the service wakes up.
>
> The notes features work on the live demo; the AI writing assistant is switched off there until an OpenAI API key is configured.

A modern, AI-powered notes application - a lightweight Notion/Apple Notes
alternative with a built-in writing assistant. Built with **FastAPI**,
**SQLAlchemy 2.x**, **Alembic**, and the **OpenAI Responses API**, on top of
a vanilla HTML/CSS/JavaScript frontend (no build step required).

> This project was written as a reference implementation for a small,
> production-shaped notes application: real database design, a clean
> service/repository architecture, a full REST API, and genuine AI features
> (structured output, streaming, function calling) rather than a toy demo.

---

## Table of Contents

- [AI Notes App](#ai-notes-app)
  - [Table of Contents](#table-of-contents)
  - [Project Overview](#project-overview)
  - [AI Notes on Anna AI OS](#ai-notes-on-anna-ai-os)
  - [Features](#features)
  - [Technology Stack](#technology-stack)
  - [Architecture](#architecture)
  - [Folder Structure](#folder-structure)
  - [Database Design](#database-design)
    - [Entities](#entities)
    - [Relationships](#relationships)
    - [ER Diagram](#er-diagram)
    - [CRUD Explanation](#crud-explanation)
    - [SQLite Guide](#sqlite-guide)
    - [PostgreSQL Guide](#postgresql-guide)
    - [SQLAlchemy Guide](#sqlalchemy-guide)
    - [Alembic Guide](#alembic-guide)
  - [Installation Guide](#installation-guide)
    - [Python Installation](#python-installation)
    - [Visual Studio Code Setup](#visual-studio-code-setup)
    - [Creating a Virtual Environment](#creating-a-virtual-environment)
    - [Installing Dependencies](#installing-dependencies)
    - [Setting up the .env file](#setting-up-the-env-file)
  - [Running the Application](#running-the-application)
  - [Running Migrations](#running-migrations)
    - [Using SQLite](#using-sqlite)
    - [Switching to PostgreSQL](#switching-to-postgresql)
  - [API Documentation](#api-documentation)
    - [Swagger](#swagger)
    - [Example Requests](#example-requests)
    - [Example Responses](#example-responses)
  - [Screenshots](#screenshots)
  - [Troubleshooting](#troubleshooting)
  - [Future Improvements](#future-improvements)
  - [Deployment Guide](#deployment-guide)
  - [Contributing](#contributing)
  - [License](#license)

---

## Project Overview

AI Notes App lets you capture, organize, and improve your notes in one
place. Notes live in folders, can carry tags, can be favorited, archived,
or trashed (soft-delete with restore), and every meaningful edit is
recorded in a revision history you can browse and roll back to.

On top of that, a dedicated **AI Assistant panel** in the editor can
summarize a note, improve its writing, fix grammar, rewrite/expand/shorten
it, translate it, or transform it into action items, key points, meeting
notes, study notes, flashcards, or a quiz - all backed by the OpenAI
Responses API with structured JSON output where it matters.

## AI Notes on Anna AI OS

AI Notes is also packaged as an **Anna App** in [`anna-app/`](anna-app/):
a static UI bundle that runs in a window inside [Anna](https://anna.partners).
It focuses on one workflow:

**select notes → AI processing → review → confirm → save**

- Select one note or many, then **Summarise** (one combined summary with key
  points and action items), **Suggest organisation** (better titles,
  folders and tags), **Study materials** (key points, flashcards and a
  multiple-choice quiz) or **Translate…** (into any language you type).
- Nothing is saved automatically. You edit the summary, tick the action
  items to keep, and approve or reject every suggested change field by
  field, then confirm.
- Originals are never overwritten silently. Summaries, study materials and
  translations become new notes (a translation can replace the original only
  if you choose that),
  every change is kept in version history with one-click restore, and the
  last AI change can be undone.
- Notes are stored with Anna's per-user storage and AI runs on each user's
  own Anna AI quota, so the Anna app needs **no API keys and no server**.
  Repeating a request on an unchanged selection reuses the earlier result
  instead of calling the AI again.

The Anna app and this FastAPI web app are separate: they share the AI
prompts (`services/ai_service.py`, exported with
`scripts/export_anna_prompts.py`) but not their notes. The web backend has
no user accounts, so the Anna app does not call it (see the audit for the
reasoning).

| Document | What it covers |
|---|---|
| [ANNA_DEVELOPMENT_SETUP.md](ANNA_DEVELOPMENT_SETUP.md) | Beginner guide: install, run locally with mock or real AI, test, publish |
| [ANNA_PLATFORM_INTEGRATION_GUIDE.md](ANNA_PLATFORM_INTEGRATION_GUIDE.md) | How Anna Apps work and the decisions made for AI Notes |
| [ANNA_INTEGRATION_AUDIT.md](ANNA_INTEGRATION_AUDIT.md) | Audit of this codebase before the integration |
| [FINAL_AUDIT_REPORT.md](FINAL_AUDIT_REPORT.md) | Final independent audit: problems found, severity, what was fixed |
| [FINAL_QA_TEST_REPORT.md](FINAL_QA_TEST_REPORT.md) | Final test results (PASS / FAIL / NOT TESTED / BLOCKED) with evidence |
| [ANNA_FOUNDING_BUILDER_READINESS.md](ANNA_FOUNDING_BUILDER_READINESS.md) | Founding Builder Program rules and what this app still needs |
| [PRIVACY.md](PRIVACY.md) | Privacy policy of the Anna app (published; linked from the Anna Store listing) |
| [ANNA_INTEGRATION_TEST_REPORT.md](ANNA_INTEGRATION_TEST_REPORT.md) | Earlier, dated integration test record (superseded) |

Quick start (Node.js 22+):

```bash
cd anna-app
npm install
npm test          # unit tests with Anna's official test harness
npm run validate  # manifest + bundle checks
npm run dev       # local Anna harness at http://localhost:5180 (mock AI, Summarise)
# other mock answers: npm run dev:organise | dev:study | dev:translate
```

Screenshots (real Anna AI): [`anna-app/screenshots/`](anna-app/screenshots/).

```bash
# real AI on your own Anna quota (after `npx anna-app login --host https://anna.partners`)
npm run dev:real
```

## Features

**Core note-taking**
- Create, read, update, delete notes
- Duplicate, archive, favorite, and restore notes
- Soft-delete (trash) with permanent-delete option
- Folders with color/icon, and many-to-many tags
- Full revision history per note, with restore-to-version
- Auto-save while typing (debounced)
- Markdown editing with a live preview

**Search**
- Full-text search across title and content
- Filter by folder, by tag, by favorite status
- Sort by last updated, created date, or title
- Pagination

**AI writing assistant** (OpenAI Responses API)
- Summarize · Improve writing · Fix grammar · Rewrite · Expand · Shorten · Translate
- Extract action items · Extract key points · Generate meeting notes
- Generate study notes · Generate flashcards · Generate a quiz
- Streaming output for free-text actions (Server-Sent Events)
- Strict JSON-schema structured output for list/quiz/flashcard actions
- A `get_word_count` function-calling tool the model can invoke

**Frontend**
- Sidebar with views (All / Favorites / Archived / Trash), folders, and tags
- Responsive dashboard with note cards
- Two-column editor: writing surface + AI panel
- Light/dark theme, persisted per browser
- Keyboard shortcuts (new note, save, search focus, preview toggle)
- Toast notifications for every action

**Engineering**
- Repository pattern (`crud.py`) + service layer (`services/`)
- Pydantic v2 request/response validation
- SQLAlchemy 2.x ORM with typed models, indexes, and constraints
- Alembic migrations (SQLite and PostgreSQL compatible)
- Centralized structured logging (DB, AI, errors, performance)
- Basic in-memory rate limiting on AI endpoints
- Pytest test suite covering CRUD, search, validation, and AI contracts

---

## Technology Stack

**Backend**
- Python 3.12+
- FastAPI - web framework
- SQLAlchemy 2.x - ORM
- Alembic - database migrations
- SQLite (default) / PostgreSQL (production-ready)
- Pydantic v2 - validation & settings
- OpenAI Python SDK - Responses API
- python-dotenv - environment configuration

**Frontend**
- HTML5, CSS3 (hand-written design system, no framework)
- Vanilla JavaScript (ES6+), no build step

---

## Architecture

The codebase follows a layered architecture so that each concern has
exactly one place to live:

```
Router (routers/*.py)
   │  - HTTP concerns only: path/query params, status codes, auth
   ▼
Service (services/*.py)
   │  - Business logic: orchestration, side effects, logging
   ▼
Repository (crud.py)
   │  - Data access only: SQLAlchemy queries, one function per operation
   ▼
ORM Models (models.py)  ──►  Database (SQLite / PostgreSQL)
```

- **Repository pattern (`crud.py`)** - every database operation (create a
  note, search notes, toggle a favorite, ...) is a small, single-purpose
  function that takes a `Session` and returns ORM objects. Routers and
  services never write raw queries themselves.
- **Service layer (`services/`)** - `note_service.py`, `search_service.py`,
  `database_service.py`, and `ai_service.py` hold logic that's more than a
  single query: applying an AI result back onto a note (with a history
  entry), assembling a paginated search response, checking DB connectivity,
  or talking to OpenAI.
- **ORM & relationships** - `models.py` defines `Folder`, `Note`, `Tag`,
  `Favorite`, and `History`, with `Folder 1->N Note`, `Note M->N Tag`,
  `Note 1->N History`, and `Note 1->0..1 Favorite`.
- **Indexes** - on `notes.title`, `notes.status`, `notes.folder_id`,
  `notes.updated_at`, `notes.is_pinned`, `tags.name`, `favorites.note_id`,
  `history.note_id`, `history.created_at`, and `folders.position` - chosen
  to match the actual query patterns in `crud.py` (search, sort, filter).
- **Migrations (Alembic)** - the schema is defined once as SQLAlchemy
  models and expressed as versioned migration scripts under
  `alembic/versions/`, so both SQLite and PostgreSQL are provisioned the
  same way.
- **REST API** - one `APIRouter` per resource (`notes`, `folders`,
  `search`, `ai`, `health`), each returning Pydantic schemas so responses
  are validated and documented automatically via FastAPI's OpenAPI
  generation.
- **Prompt engineering & the Responses API** - `services/ai_service.py`
  defines a dedicated system prompt (`instructions`) per AI action, uses
  `text={"format": {"type": "json_schema", ...}}` for actions that must
  return structured data (flashcards, quiz, action items, ...), demonstrates
  **streaming** via `client.responses.stream(...)` for free-text actions,
  and demonstrates **function calling** with a `get_word_count` tool the
  model can invoke mid-response.

---

## Folder Structure

```
ai-notes-app/
├── README.md
├── LICENSE
├── .gitignore
├── requirements.txt
├── .env.example
├── alembic.ini
├── main.py # FastAPI app: middleware, routers, templates
├── config.py # Pydantic Settings (env-driven configuration)
├── database.py # Engine, session factory, Base, get_db
├── models.py # SQLAlchemy ORM models
├── schemas.py # Pydantic request/response schemas
├── crud.py # Repository pattern: all DB queries
├── dependencies.py # FastAPI dependencies (404s, rate limit)
├── logging_config.py # Structured logging setup
│
├── routers/
│   ├── notes.py # /api/notes  - CRUD, duplicate/archive/favorite
│   ├── folders.py # /api/folders - CRUD
│   ├── search.py # /api/search  - full-text search, tags
│   ├── ai.py # /api/ai      - generate & stream
│   └── health.py # /api/health  - health check
│
├── services/
│   ├── ai_service.py # OpenAI Responses API integration
│   ├── note_service.py # Note business logic
│   ├── search_service.py # Search orchestration
│   └── database_service.py # Connectivity checks, stats
│
├── templates/
│   ├── index.html # Dashboard
│   ├── editor.html # Note editor + AI panel
│   └── settings.html # Settings / status / stats
│
├── static/
│   ├── css/
│   │   ├── style.css # Design system + dashboard
│   │   └── editor.css # Editor + AI panel
│   └── js/
│       ├── app.js # Dashboard logic
│       ├── editor.js # Editor + AI assistant logic
│       ├── search.js # Shared API client, toasts, markdown renderer
│       └── theme.js # Light/dark theme handling
│
├── alembic/
│   ├── env.py
│   ├── script.py.mako
│   └── versions/
│       └── 0001_initial_schema.py
│
├── tests/
│   ├── conftest.py
│   ├── test_notes_crud.py
│   ├── test_folders.py
│   ├── test_search.py
│   ├── test_validation.py
│   ├── test_ai_endpoints.py
│   └── test_health.py
│
└── docs/
    ├── ARCHITECTURE.md
    ├── API.md
    └── DATABASE.md
```

---

## Database Design

### Entities

| Model      | Purpose                                                        |
| ---------- | -------------------------------------------------------------- |
| `Folder`   | Organizational container for notes                             |
| `Note`     | The core entity: title, content, status, word/char counts      |
| `Tag`      | Free-form label, many-to-many with `Note`                      |
| `Favorite` | Explicit favorite marker with its own `favorited_at` timestamp |
| `History`  | Append-only revision snapshot for a note (undo / audit trail)  |

### Relationships

- `Folder` **1 -> N** `Note` (a note's `folder_id` is nullable; deleting a
  folder sets its notes' `folder_id` to `NULL` rather than deleting them)
- `Note` **M -> N** `Tag` (through the `note_tags` association table)
- `Note` **1 -> N** `History` (cascade-deleted with the note)
- `Note` **1 -> 0..1** `Favorite` (cascade-deleted with the note)

### ER Diagram

```mermaid
erDiagram
    FOLDER ||--o{ NOTE : contains
    NOTE }o--o{ TAG : tagged_with
    NOTE ||--o{ HISTORY : has_versions
    NOTE ||--o| FAVORITE : favorited_as

    FOLDER {
        string id PK
        string name
        string color
        string icon
        int position
        datetime created_at
        datetime updated_at
    }
    NOTE {
        string id PK
        string title
        text content
        string content_format
        string status
        bool is_pinned
        string folder_id FK
        int word_count
        int char_count
        datetime created_at
        datetime updated_at
        datetime archived_at
        datetime deleted_at
    }
    TAG {
        string id PK
        string name
        string color
        datetime created_at
    }
    FAVORITE {
        string id PK
        string note_id FK
        datetime favorited_at
    }
    HISTORY {
        string id PK
        string note_id FK
        string title_snapshot
        text content_snapshot
        string change_type
        string change_summary
        datetime created_at
    }
```

### CRUD Explanation

All database access goes through `crud.py`. For example, creating a note:

```python
def create_note(db: Session, payload: schemas.NoteCreate) -> models.Note:
    note = models.Note(title=payload.title, content=payload.content, ...)
    for tag_name in payload.tag_names:
        note.tags.append(get_or_create_tag(db, tag_name))
    db.add(note)
    db.flush()
    db.add(models.History(note_id=note.id, ..., change_type="create"))
    db.commit()
    db.refresh(note)
    return note
```

Every write that changes `title` or `content` writes a `History` row, so
undo/version-browsing is "free" - it's just another `SELECT` on the
`history` table.

### SQLite Guide

SQLite is the zero-config default - perfect for local development and
small deployments.

```bash
# .env
DATABASE_URL=sqlite:///./notes.db
```

The app enables `PRAGMA foreign_keys=ON` and `PRAGMA journal_mode=WAL` on
every connection (see `database.py`) so foreign-key constraints are
enforced and concurrent reads don't block writes.

### PostgreSQL Guide

For production, point `DATABASE_URL` at a PostgreSQL database - no code
changes are required:

```bash
# .env
DATABASE_URL=postgresql+psycopg2://notes_user:notes_password@localhost:5432/ai_notes_db
```

Create the database and role first:

```sql
CREATE USER notes_user WITH PASSWORD 'notes_password';
CREATE DATABASE ai_notes_db OWNER notes_user;
```

Then run migrations (see [Running Migrations](#running-migrations)) to
create the schema. `psycopg2-binary` is already in `requirements.txt`.

### SQLAlchemy Guide

- Models use SQLAlchemy 2.x's typed `Mapped[...]` / `mapped_column(...)`
  style (`models.py`).
- `database.py` builds one `Engine` from `DATABASE_URL`, with SQLite-
  specific connection args and a PostgreSQL-specific connection pool.
- `get_db()` is a FastAPI dependency that yields one `Session` per request
  and always closes it, even on error.
- `Base.metadata.create_all()` is called automatically on startup **only
  when using SQLite** (`main.py`), for zero-friction local development.
  PostgreSQL deployments should always use Alembic migrations.

### Alembic Guide

Alembic is fully wired up and reads its target database from the app's own
`config.py` (`alembic/env.py`), so there's only one place your database URL
is configured.

```bash
# Apply all migrations
alembic upgrade head

# Create a new migration after changing models.py
alembic revision --autogenerate -m "add note pinning"

# Roll back one migration
alembic downgrade -1
```

---

## Installation Guide

### Python Installation

Install **Python 3.12 or newer**.

- **Windows**: download from [python.org](https://www.python.org/downloads/)
  and check "Add Python to PATH" during install.
- **macOS**: `brew install python@3.12`
- **Linux (Debian/Ubuntu)**: `sudo apt install python3.12 python3.12-venv`

Verify with:

```bash
python3 --version
```

### Visual Studio Code Setup

1. Install [Visual Studio Code](https://code.visualstudio.com/).
2. Install the **Python** extension (Microsoft).
3. Open the `ai-notes-app` folder: `File -> Open Folder...`.
4. Once the virtual environment is created (next section), select it as
   your interpreter: `Ctrl/Cmd+Shift+P -> Python: Select Interpreter -> .venv`.
5. (Optional) Install the **SQLite Viewer** extension to browse `notes.db`
   directly inside VS Code.

### Creating a Virtual Environment

```bash
# from the ai-notes-app/ directory
python3 -m venv .venv

# activate it
source .venv/bin/activate # macOS / Linux
.venv\Scripts\activate # Windows (cmd/PowerShell)
```

### Installing Dependencies

```bash
pip install --upgrade pip
pip install -r requirements.txt
```

### Setting up the .env file

```bash
cp .env.example .env
```

Then open `.env` and set at minimum:

```bash
OPENAI_API_KEY=sk-...your-key...
```

The app runs perfectly well **without** an OpenAI key - every note-taking
feature works, and AI endpoints simply return `503 Service Unavailable`
with a clear message until a key is configured.

---

## Running the Application

```bash
uvicorn main:app --reload
```

Then open **http://127.0.0.1:8000** in your browser. The interactive API
docs are at **http://127.0.0.1:8000/docs**.

On first run against SQLite, tables are created automatically - there's
nothing else to do. To run against PostgreSQL, see the next section.

## Running Migrations

```bash
# Point DATABASE_URL at your target database in .env, then:
alembic upgrade head
```

### Using SQLite

No migration step is strictly required (tables auto-create on startup),
but running `alembic upgrade head` also works against SQLite and is the
recommended path once you start tracking schema changes.

### Switching to PostgreSQL

1. Update `DATABASE_URL` in `.env` to your PostgreSQL connection string.
2. Run `alembic upgrade head` to create the schema.
3. Start the app as usual - `database.py` detects the `postgresql+psycopg2`
   prefix and configures a connection pool automatically.

---

## API Documentation

### Swagger

FastAPI generates interactive, always-up-to-date API documentation:

- **Swagger UI**: `/docs`
- **ReDoc**: `/redoc`
- **Raw OpenAPI schema**: `/openapi.json`

### Example Requests

**Create a note**

```bash
curl -X POST http://127.0.0.1:8000/api/notes \
  -H "Content-Type: application/json" \
  -d '{"title": "Grocery List", "content": "milk, eggs, bread", "tag_names": ["errands"]}'
```

**Search notes**

```bash
curl "http://127.0.0.1:8000/api/search?q=grocery&sort_by=updated_at&sort_order=desc&page=1&page_size=20"
```

**Summarize a note with AI**

```bash
curl -X POST http://127.0.0.1:8000/api/ai/generate \
  -H "Content-Type: application/json" \
  -d '{"action": "summarize", "text": "Long meeting transcript here..."}'
```

### Example Responses

**`POST /api/notes` -> `201 Created`**

```json
{
  "id": "c3a6e2f0-...",
  "title": "Grocery List",
  "content": "milk, eggs, bread",
  "content_format": "markdown",
  "status": "active",
  "is_pinned": false,
  "folder_id": null,
  "word_count": 3,
  "char_count": 18,
  "created_at": "2025-01-01T12:00:00Z",
  "updated_at": "2025-01-01T12:00:00Z",
  "archived_at": null,
  "deleted_at": null,
  "tags": [{ "id": "...", "name": "errands", "color": "#8b5cf6", "created_at": "..." }],
  "is_favorite": false
}
```

**`POST /api/ai/generate` (action=`flashcards`) -> `200 OK`**

```json
{
  "action": "flashcards",
  "result_text": null,
  "result_json": {
    "flashcards": [
      { "question": "What is the capital of France?", "answer": "Paris" }
    ]
  },
  "model": "gpt-4.1-mini",
  "note_id": null
}
```

---

## Screenshots

> Replace these placeholders with real screenshots once you've run the app locally.

![Dashboard](docs/screenshots/dashboard.png)
![Editor with AI panel](docs/screenshots/editor.png)
![Dark mode](docs/screenshots/dark-mode.png)

---

## Troubleshooting

| Symptom                                               | Likely cause                                             | Fix                                                            |
| ----------------------------------------------------- | -------------------------------------------------------- | -------------------------------------------------------------- |
| `OPENAI_API_KEY is not configured` on every AI action | `.env` missing or key not set                            | Copy `.env.example` to `.env` and set `OPENAI_API_KEY`         |
| `ModuleNotFoundError` on startup                      | Virtual environment not activated, or deps not installed | `source .venv/bin/activate && pip install -r requirements.txt` |
| `sqlite3.OperationalError: database is locked`        | Multiple processes writing to SQLite concurrently        | Use PostgreSQL for multi-worker/production deployments         |
| `429 Too Many Requests` from `/api/ai/*`              | The built-in rate limiter tripped                        | Wait a minute, or raise `RATE_LIMIT_PER_MINUTE` in `.env`      |
| CORS errors calling the API from another origin       | Origin not in `CORS_ORIGINS`                             | Add it (comma-separated) to `.env`                             |
| Alembic can't find `config`/`models`                  | Run alembic commands **from the project root**           | `cd ai-notes-app && alembic upgrade head`                      |
| Port 8000 already in use                              | Another process is bound to it                           | `uvicorn main:app --reload --port 8001`                        |

---

## Future Improvements

- Real-time multi-device sync (WebSockets)
- User accounts and per-user note ownership
- Rich WYSIWYG editor (currently Markdown + preview)
- File/image attachments on notes
- Offline-first PWA support
- Vector-embedding-based semantic search alongside full-text search
- Export to PDF / Markdown / DOCX
- Redis-backed distributed rate limiting for multi-instance deployments

## Deployment Guide

**Docker (recommended for production)**

```dockerfile
FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
ENV DATABASE_URL=postgresql+psycopg2://notes_user:notes_password@db:5432/ai_notes_db
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
```

```bash
docker build -t ai-notes-app .
docker run -p 8000:8000 --env-file .env ai-notes-app
```

**Bare-metal / VM**

1. Provision PostgreSQL and set `DATABASE_URL` accordingly.
2. `pip install -r requirements.txt`
3. `alembic upgrade head`
4. Run behind a process manager, e.g.:
   ```bash
   gunicorn main:app -k uvicorn.workers.UvicornWorker -w 4 -b 0.0.0.0:8000
   ```
5. Put Nginx or Caddy in front for TLS termination and static-file caching.

Set `APP_ENV=production` and `DEBUG=false` in `.env` for production
deployments.

## Contributing

1. Fork the repository and create a feature branch.
2. Run the test suite before opening a PR: `pytest` (and `npm test` in `anna-app/` if you changed the Anna app). CI runs both on every pull request.
3. Follow the existing style: type hints, docstrings on modules/functions,
   and the repository/service layering described in
   [Architecture](#architecture).
4. Open a pull request describing the change and its motivation.

## License

Released under the [MIT License](LICENSE).
