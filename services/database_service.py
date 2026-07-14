"""
services/database_service.py
==============================
Database-level utilities: connectivity checks (for the health endpoint)
and lightweight statistics used by the settings/dashboard UI.
"""
from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

import models
from database import engine
from logging_config import db_logger


def check_connection() -> bool:
    """Attempt a trivial query to confirm the database is reachable."""
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return True
    except Exception as exc:  # noqa: BLE001
        db_logger.error("Database connectivity check failed: %s", exc)
        return False


def get_stats(db: Session) -> dict:
    """Return simple aggregate counts, useful for a settings/dashboard view."""
    total_notes = db.scalar(select(func.count(models.Note.id))) or 0
    active_notes = db.scalar(
        select(func.count(models.Note.id)).where(models.Note.status == models.NoteStatus.ACTIVE)
    ) or 0
    archived_notes = db.scalar(
        select(func.count(models.Note.id)).where(models.Note.status == models.NoteStatus.ARCHIVED)
    ) or 0
    deleted_notes = db.scalar(
        select(func.count(models.Note.id)).where(models.Note.status == models.NoteStatus.DELETED)
    ) or 0
    total_folders = db.scalar(select(func.count(models.Folder.id))) or 0
    total_tags = db.scalar(select(func.count(models.Tag.id))) or 0
    total_favorites = db.scalar(select(func.count(models.Favorite.id))) or 0

    return {
        "total_notes": total_notes,
        "active_notes": active_notes,
        "archived_notes": archived_notes,
        "deleted_notes": deleted_notes,
        "total_folders": total_folders,
        "total_tags": total_tags,
        "total_favorites": total_favorites,
    }
