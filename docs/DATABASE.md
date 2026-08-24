# Database Design

See the [ER diagram in the README](../README.md#er-diagram) for the visual
overview. This document covers the reasoning behind specific choices.

## Primary keys

Every table uses a client-generatable UUID string (`String(36)`) as its
primary key, generated in Python (`uuid.uuid4()`) rather than relying on
an auto-incrementing integer from the database. This means:

- IDs can be generated before the row is inserted (useful for building
  related rows in the same transaction, e.g. a `Note` and its first
  `History` row).
- IDs are safe to expose directly in the REST API and URLs without leaking
  information about table size or insertion order.

## Status as a soft-delete mechanism

`Note.status` is one of `active`, `archived`, or `deleted`. Deleting a
note through the normal API (`DELETE /api/notes/{id}`) sets
`status=deleted` and `deleted_at=now()` rather than removing the row -
this is what powers the Trash view and the ability to restore a note.
A separate `DELETE /api/notes/{id}/permanent` endpoint performs a real
`DELETE` for when the user empties the trash.

## Why a separate `Favorite` table instead of a boolean on `Note`?

A dedicated table gives us `favorited_at`, which lets the Favorites view
sort by "most recently favorited" rather than only by note-updated-time -
a small but meaningful UX detail. It also keeps the favorite/unfavorite
operation atomic and simple (`crud.toggle_favorite`).

## Why `History` instead of just overwriting `Note.content`?

Every AI transformation (`summarize`, `rewrite`, ...) can optionally be
"applied" back onto a note. Applying a rewrite is destructive by nature -
the old content is replaced - so before any content-or-title-changing
update, the previous version is snapshotted into `History`. This gives
users a lightweight undo/version-browsing feature almost for free (see
`GET /api/notes/{id}/history`), and makes it possible to see exactly what
an AI action changed.

## Indexing strategy

Indexes were added to match `crud.py`'s actual query patterns, not
speculatively:

| Index | Used by |
|---|---|
| `ix_notes_status` | Every list/search query filters by status |
| `ix_notes_folder_id` | Folder-scoped views and `folder_note_count` |
| `ix_notes_updated_at` | Default sort order |
| `ix_notes_title` | Title search (`ILIKE`) and title sort |
| `ix_notes_is_pinned` | Pinned-first ordering |
| `ix_tags_name` | Tag filtering and `get_or_create_tag` lookups |
| `ix_favorites_note_id` | Favorite-status joins |
| `ix_history_note_id`, `ix_history_created_at` | History listing, newest-first |
| `ix_folders_position` | Folder ordering in the sidebar |

## SQLite vs. PostgreSQL differences handled in code

- `database.py` sets `check_same_thread=False` and enables
  `PRAGMA foreign_keys=ON` / `PRAGMA journal_mode=WAL` only for SQLite.
- `models.py` uses `Enum(..., native_enum=False)` for `Note.status` so the
  same column type (a plain `VARCHAR` with a `CHECK`-free string value)
  works identically on both SQLite (no native enum support) and
  PostgreSQL.
- Connection pooling (`pool_size`, `max_overflow`, `pool_pre_ping`) is only
  configured for PostgreSQL, where a real connection pool matters.
