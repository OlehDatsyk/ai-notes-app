# Architecture

This document expands on the architecture summary in the main README.

## Layers

```
HTTP request
   │
   ▼
routers/*.py        (FastAPI APIRouter)
   - Parse/validate path, query, and body params (via Pydantic schemas)
   - Resolve path params to ORM objects via dependencies.py (404 handling)
   - Call into services/ or crud.py
   - Map results back onto response schemas
   - No SQL, no business rules
   │
   ▼
services/*.py
   - Orchestrate multi-step operations (e.g. "apply an AI rewrite and log
     a history entry")
   - Own logging for the concern they represent
   - Call crud.py for actual persistence
   │
   ▼
crud.py
   - One function per database operation
   - Pure data access: SQLAlchemy Core/ORM statements only
   - No HTTP concerns, no business rules
   │
   ▼
models.py + database.py
   - ORM model definitions, relationships, indexes, constraints
   - Engine/session lifecycle
```

## Why a repository layer?

Putting every query behind a small function in `crud.py` means:

- Query logic is testable in isolation (see `tests/test_notes_crud.py`,
  which exercises it indirectly through the API, and could just as easily
  call `crud.py` functions directly against `db_session`).
- Routers stay thin and readable - a router function is rarely more than
  "validate -> call one function -> return".
- If the persistence layer ever changes (e.g. adding a caching layer, or
  swapping an ORM call for raw SQL for a hot path), only `crud.py` changes.

## Why a service layer on top of that?

Some operations are more than "insert a row": applying an AI-generated
rewrite to a note also has to record a `History` entry with a specific
`change_summary`; toggling a favorite needs to log the resulting state.
`services/note_service.py` is where that orchestration lives, so routers
don't accumulate multi-step business logic.

## Prompt engineering & the Responses API

`services/ai_service.py` centralizes every OpenAI call. Two important
design choices:

1. **One system prompt per action.** Rather than a single generic prompt
   with an "action" variable spliced in, each action
   (`summarize`, `fix_grammar`, `flashcards`, ...) has its own carefully
   worded `instructions` string with explicit constraints ("return only
   the corrected text", "make the minimum number of changes necessary").
   This is deliberate prompt engineering, not templating.

2. **Structured actions vs. free-text actions.** Actions that should
   return a list or object (`action_items`, `key_points`, `meeting_notes`,
   `study_notes`, `flashcards`, `quiz`) use
   `text={"format": {"type": "json_schema", "strict": True, ...}}` with an
   explicit JSON Schema, so the response is guaranteed-parseable JSON -
   no regex-scraping of free text. Free-text actions
   (`summarize`, `improve_writing`, `rewrite`, ...) are streamed token-by-
   token via `client.responses.stream(...)` for a responsive UI, and can
   invoke the `get_word_count` function-calling tool if the model decides
   it needs an exact count rather than an estimate.

## Request performance & error handling

`main.py` installs:

- A `@app.middleware("http")` wrapper that times every request and logs it
  through `logging_config.perf_logger`, also attaching an
  `X-Process-Time-Ms` response header.
- A `RequestValidationError` handler that logs and returns a consistent
  `422` shape.
- A catch-all `Exception` handler that logs the full traceback (via
  `logging_config.error_logger`) and returns a generic `500` - so internal
  error details never leak to clients.
