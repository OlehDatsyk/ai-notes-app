"""
services/note_service.py
=========================
Business logic for notes that goes beyond simple CRUD: duplication,
archiving/restoring, favoriting, and applying AI results back onto a note
with a proper history entry.
"""
from sqlalchemy.orm import Session

import crud
import models
import schemas
from logging_config import db_logger


def create_note(db: Session, payload: schemas.NoteCreate) -> models.Note:
    note = crud.create_note(db, payload)
    db_logger.info("Note created: id=%s title=%r", note.id, note.title)
    return note


def update_note(db: Session, note: models.Note, payload: schemas.NoteUpdate) -> models.Note:
    note = crud.update_note(db, note, payload)
    db_logger.info("Note updated: id=%s", note.id)
    return note


def apply_ai_result_to_note(db: Session, note: models.Note, new_content: str, action: str) -> models.Note:
    """Persist an AI-generated rewrite back onto the note, with a labeled
    history entry so the user can see (and revert) the AI's change."""
    payload = schemas.NoteUpdate(content=new_content)
    note = crud.update_note(db, note, payload, change_summary=f"AI action: {action}")
    db_logger.info("AI result applied to note: id=%s action=%s", note.id, action)
    return note


def duplicate_note(db: Session, note: models.Note) -> models.Note:
    copy = crud.duplicate_note(db, note)
    db_logger.info("Note duplicated: source=%s copy=%s", note.id, copy.id)
    return copy


def archive_note(db: Session, note: models.Note) -> models.Note:
    note = crud.archive_note(db, note)
    db_logger.info("Note archived: id=%s", note.id)
    return note


def restore_note(db: Session, note: models.Note) -> models.Note:
    note = crud.restore_note(db, note)
    db_logger.info("Note restored: id=%s", note.id)
    return note


def soft_delete_note(db: Session, note: models.Note) -> models.Note:
    note = crud.soft_delete_note(db, note)
    db_logger.info("Note soft-deleted: id=%s", note.id)
    return note


def toggle_favorite(db: Session, note: models.Note) -> bool:
    is_favorite = crud.toggle_favorite(db, note)
    db_logger.info("Note favorite toggled: id=%s favorite=%s", note.id, is_favorite)
    return is_favorite


def note_to_read_schema(note: models.Note) -> schemas.NoteRead:
    data = schemas.NoteRead.model_validate(note)
    data.is_favorite = note.favorite is not None
    return data


def note_to_list_item(note: models.Note) -> schemas.NoteListItem:
    preview_source = note.content or ""
    preview = preview_source.strip().replace("\n", " ")[:160]
    data = schemas.NoteListItem.model_validate(note)
    data.is_favorite = note.favorite is not None
    data.preview = preview
    return data
