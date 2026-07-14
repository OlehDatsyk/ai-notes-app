# API Reference (Summary)

Full interactive documentation is always available at `/docs` (Swagger UI)
and `/redoc` once the app is running. This file summarizes the endpoints
for quick reference.

## Notes — `/api/notes`

| Method | Path | Description |
|---|---|---|
| POST | `/api/notes` | Create a note |
| GET | `/api/notes` | List active notes |
| GET | `/api/notes/favorites` | List favorite notes |
| GET | `/api/notes/archived` | List archived notes |
| GET | `/api/notes/trash` | List trashed notes |
| GET | `/api/notes/{id}` | Get a single note |
| PUT | `/api/notes/{id}` | Update a note |
| DELETE | `/api/notes/{id}` | Soft-delete (trash) a note |
| DELETE | `/api/notes/{id}/permanent` | Permanently delete a note |
| POST | `/api/notes/{id}/duplicate` | Duplicate a note |
| POST | `/api/notes/{id}/archive` | Archive a note |
| POST | `/api/notes/{id}/restore` | Restore an archived/trashed note |
| POST | `/api/notes/{id}/favorite` | Toggle favorite status |
| GET | `/api/notes/{id}/history` | Get revision history |

## Folders — `/api/folders`

| Method | Path | Description |
|---|---|---|
| POST | `/api/folders` | Create a folder |
| GET | `/api/folders` | List folders (with note counts) |
| GET | `/api/folders/{id}` | Get a single folder |
| PUT | `/api/folders/{id}` | Update a folder |
| DELETE | `/api/folders/{id}` | Delete a folder |

## Search — `/api/search`

| Method | Path | Description |
|---|---|---|
| GET | `/api/search` | Full-text search with filters, sort, pagination |
| GET | `/api/search/tags` | List all tags |

Query parameters for `GET /api/search`: `q`, `folder_id`, `tags`
(repeatable), `status`, `is_favorite`, `sort_by`
(`updated_at`\|`created_at`\|`title`), `sort_order` (`asc`\|`desc`), `page`,
`page_size`.

## AI — `/api/ai`

| Method | Path | Description |
|---|---|---|
| POST | `/api/ai/generate` | Run any AI action, get the full result |
| POST | `/api/ai/stream` | Stream a free-text AI action as SSE |

`action` must be one of: `summarize`, `improve_writing`, `fix_grammar`,
`rewrite`, `expand`, `shorten`, `translate`, `action_items`, `key_points`,
`meeting_notes`, `study_notes`, `flashcards`, `quiz`.

`translate` additionally requires `target_language`. Structured actions
(`action_items`, `key_points`, `meeting_notes`, `study_notes`,
`flashcards`, `quiz`) are not available on `/api/ai/stream`.

## Health — `/api/health`

| Method | Path | Description |
|---|---|---|
| GET | `/api/health` | API/database/AI configuration status |
