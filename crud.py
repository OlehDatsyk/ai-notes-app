"""
crud.py
=======
Repository-pattern data access layer.

Every function here takes a `Session` and performs exactly one focused
database operation. Routers and services call into this module instead of
touching the ORM directly - this keeps query logic in one place, makes it
testable in isolation, and keeps the API layer thin.
"""
from datetime import datetime, timezone
from math import ceil
from typing import Optional

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

import models
import schemas


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _word_char_count(text: str) -> tuple[int, int]:
    words = len(text.split()) if text else 0
    chars = len(text) if text else 0
    return words, chars


# ---------------------------------------------------------------------------
# Folder CRUD
# ---------------------------------------------------------------------------
def create_folder(db: Session, payload: schemas.FolderCreate) -> models.Folder:
    folder = models.Folder(**payload.model_dump())
    db.add(folder)
    db.commit()
    db.refresh(folder)
    return folder


def get_folder(db: Session, folder_id: str) -> Optional[models.Folder]:
    return db.get(models.Folder, folder_id)


def list_folders(db: Session) -> list[models.Folder]:
    stmt = select(models.Folder).order_by(models.Folder.position.asc(), models.Folder.name.asc())
    return list(db.scalars(stmt).all())


def update_folder(db: Session, folder: models.Folder, payload: schemas.FolderUpdate) -> models.Folder:
    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(folder, field, value)
    db.commit()
    db.refresh(folder)
    return folder


def delete_folder(db: Session, folder: models.Folder) -> None:
    db.delete(folder)
    db.commit()


def folder_note_count(db: Session, folder_id: str) -> int:
    stmt = select(func.count(models.Note.id)).where(
        models.Note.folder_id == folder_id, models.Note.status != models.NoteStatus.DELETED
    )
    return db.scalar(stmt) or 0


# ---------------------------------------------------------------------------
# Tag CRUD
# ---------------------------------------------------------------------------
def get_or_create_tag(db: Session, name: str) -> models.Tag:
    name = name.strip().lower()
    stmt = select(models.Tag).where(models.Tag.name == name)
    tag = db.scalars(stmt).first()
    if tag is None:
        tag = models.Tag(name=name)
        db.add(tag)
        db.flush()
    return tag


def list_tags(db: Session) -> list[models.Tag]:
    stmt = select(models.Tag).order_by(models.Tag.name.asc())
    return list(db.scalars(stmt).all())


def delete_tag(db: Session, tag: models.Tag) -> None:
    db.delete(tag)
    db.commit()


# ---------------------------------------------------------------------------
# Note CRUD
# ---------------------------------------------------------------------------
def create_note(db: Session, payload: schemas.NoteCreate) -> models.Note:
    words, chars = _word_char_count(payload.content)
    note = models.Note(
        title=payload.title,
        content=payload.content,
        content_format=payload.content_format,
        folder_id=payload.folder_id,
        word_count=words,
        char_count=chars,
    )
    for tag_name in payload.tag_names:
        note.tags.append(get_or_create_tag(db, tag_name))

    db.add(note)
    db.flush()

    # Seed the history table with the initial version.
    db.add(models.History(
        note_id=note.id,
        title_snapshot=note.title,
        content_snapshot=note.content,
        change_type="create",
        change_summary="Note created",
    ))

    db.commit()
    db.refresh(note)
    return note


def get_note(db: Session, note_id: str) -> Optional[models.Note]:
    return db.get(models.Note, note_id)


def update_note(
    db: Session, note: models.Note, payload: schemas.NoteUpdate, change_summary: str = "Note updated"
) -> models.Note:
    updates = payload.model_dump(exclude_unset=True, exclude={"tag_names"})

    content_changed = "content" in updates and updates["content"] != note.content
    title_changed = "title" in updates and updates["title"] != note.title

    for field, value in updates.items():
        setattr(note, field, value)

    if "content" in updates:
        words, chars = _word_char_count(note.content)
        note.word_count = words
        note.char_count = chars

    if payload.tag_names is not None:
        note.tags = [get_or_create_tag(db, name) for name in payload.tag_names]

    if content_changed or title_changed:
        db.add(models.History(
            note_id=note.id,
            title_snapshot=note.title,
            content_snapshot=note.content,
            change_type="edit",
            change_summary=change_summary,
        ))

    db.commit()
    db.refresh(note)
    return note


def soft_delete_note(db: Session, note: models.Note) -> models.Note:
    note.status = models.NoteStatus.DELETED
    note.deleted_at = _utcnow()
    db.commit()
    db.refresh(note)
    return note


def restore_note(db: Session, note: models.Note) -> models.Note:
    note.status = models.NoteStatus.ACTIVE
    note.deleted_at = None
    note.archived_at = None
    db.commit()
    db.refresh(note)
    return note


def archive_note(db: Session, note: models.Note) -> models.Note:
    note.status = models.NoteStatus.ARCHIVED
    note.archived_at = _utcnow()
    db.commit()
    db.refresh(note)
    return note


def hard_delete_note(db: Session, note: models.Note) -> None:
    db.delete(note)
    db.commit()


def duplicate_note(db: Session, note: models.Note) -> models.Note:
    copy = models.Note(
        title=f"{note.title} (Copy)",
        content=note.content,
        content_format=note.content_format,
        folder_id=note.folder_id,
        word_count=note.word_count,
        char_count=note.char_count,
        tags=list(note.tags),
    )
    db.add(copy)
    db.flush()
    db.add(models.History(
        note_id=copy.id,
        title_snapshot=copy.title,
        content_snapshot=copy.content,
        change_type="duplicate",
        change_summary=f"Duplicated from note {note.id}",
    ))
    db.commit()
    db.refresh(copy)
    return copy


def toggle_favorite(db: Session, note: models.Note) -> bool:
    """Toggle the favorite status of a note. Returns the new state."""
    if note.favorite is not None:
        db.delete(note.favorite)
        db.commit()
        return False
    db.add(models.Favorite(note_id=note.id))
    db.commit()
    return True


def list_favorites(db: Session) -> list[models.Note]:
    stmt = (
        select(models.Note)
        .join(models.Favorite, models.Favorite.note_id == models.Note.id)
        .where(models.Note.status != models.NoteStatus.DELETED)
        .order_by(models.Favorite.favorited_at.desc())
    )
    return list(db.scalars(stmt).all())


def get_note_history(db: Session, note_id: str) -> list[models.History]:
    stmt = (
        select(models.History)
        .where(models.History.note_id == note_id)
        .order_by(models.History.created_at.desc())
    )
    return list(db.scalars(stmt).all())


# ---------------------------------------------------------------------------
# Search / List
# ---------------------------------------------------------------------------
def search_notes(db: Session, query: schemas.SearchQuery) -> tuple[list[models.Note], int]:
    """Full-featured search: text, folder, tags, favorites, status, sort, pagination."""
    stmt = select(models.Note).distinct()

    status = query.status or schemas.NoteStatus.ACTIVE
    stmt = stmt.where(models.Note.status == status.value)

    if query.q:
        like = f"%{query.q.strip()}%"
        stmt = stmt.where(or_(models.Note.title.ilike(like), models.Note.content.ilike(like)))

    if query.folder_id:
        stmt = stmt.where(models.Note.folder_id == query.folder_id)

    if query.tag_names:
        normalized = [t.strip().lower() for t in query.tag_names]
        stmt = stmt.join(models.Note.tags).where(models.Tag.name.in_(normalized))

    if query.is_favorite:
        stmt = stmt.join(models.Favorite, models.Favorite.note_id == models.Note.id)

    # ---- Count total before pagination ----
    count_stmt = select(func.count()).select_from(stmt.subquery())
    total = db.scalar(count_stmt) or 0

    # ---- Sorting ----
    sort_column = {
        schemas.SortField.UPDATED_AT: models.Note.updated_at,
        schemas.SortField.CREATED_AT: models.Note.created_at,
        schemas.SortField.TITLE: models.Note.title,
    }[query.sort_by]
    sort_column = sort_column.desc() if query.sort_order == schemas.SortOrder.DESC else sort_column.asc()
    stmt = stmt.order_by(models.Note.is_pinned.desc(), sort_column)

    # ---- Pagination ----
    stmt = stmt.offset((query.page - 1) * query.page_size).limit(query.page_size)

    notes = list(db.scalars(stmt).all())
    return notes, total


def paginate_meta(total: int, page: int, page_size: int) -> tuple[int, int, int]:
    total_pages = max(1, ceil(total / page_size)) if page_size else 1
    return total, page, total_pages
