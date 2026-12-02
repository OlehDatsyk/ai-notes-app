"""
models.py
=========
SQLAlchemy ORM models for the AI Notes App.

Entities
--------
Folder    - organizational container for notes
Note      - the core entity: title, content, metadata, flags
Tag       - free-form labels, many-to-many with Note
Favorite  - explicit favorite record (supports favorited_at timestamp)
History   - append-only revision log for a note (undo / audit trail)

Relationships
-------------
Folder (1) -> (N) Note
Note   (M) -> (N) Tag        (through note_tags association table)
Note   (1) -> (N) History
Note   (1) -> (0..1) Favorite
"""
import enum
import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    Integer,
    String,
    Table,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from database import Base


def _uuid() -> str:
    return str(uuid.uuid4())


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class NoteStatus(str, enum.Enum):
    """Lifecycle state of a note."""
    ACTIVE = "active"
    ARCHIVED = "archived"
    DELETED = "deleted"  # soft-delete, allows restore


# ---------------------------------------------------------------------------
# Association table: Note <-> Tag (many-to-many)
# ---------------------------------------------------------------------------
note_tags = Table(
    "note_tags",
    Base.metadata,
    Column("note_id", String(36), ForeignKey("notes.id", ondelete="CASCADE"), primary_key=True),
    Column("tag_id", String(36), ForeignKey("tags.id", ondelete="CASCADE"), primary_key=True),
)


class Folder(Base):
    """A folder is a named container that groups related notes together."""

    __tablename__ = "folders"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    color: Mapped[str] = mapped_column(String(20), nullable=False, default="#6366f1")
    icon: Mapped[str] = mapped_column(String(50), nullable=False, default="folder")
    position: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False
    )

    # Deleting a folder must NOT delete its notes: the ORM only saves/merges
    # notes through this relationship, and on folder delete it sets each
    # note's folder_id to NULL (matching the ON DELETE SET NULL foreign key).
    notes: Mapped[list["Note"]] = relationship(
        "Note", back_populates="folder", cascade="save-update, merge", lazy="selectin"
    )

    __table_args__ = (
        UniqueConstraint("name", name="uq_folder_name"),
        Index("ix_folders_position", "position"),
    )

    def __repr__(self) -> str:
        return f"<Folder id={self.id} name={self.name!r}>"


class Note(Base):
    """The core note entity: rich-text content plus organizational metadata."""

    __tablename__ = "notes"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    title: Mapped[str] = mapped_column(String(500), nullable=False, default="Untitled Note")
    content: Mapped[str] = mapped_column(Text, nullable=False, default="")
    content_format: Mapped[str] = mapped_column(String(20), nullable=False, default="markdown")

    status: Mapped[NoteStatus] = mapped_column(
        Enum(NoteStatus, native_enum=False, length=20), nullable=False, default=NoteStatus.ACTIVE
    )
    is_pinned: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    folder_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("folders.id", ondelete="SET NULL"), nullable=True
    )

    word_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    char_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False
    )
    archived_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    # ---- Relationships ----
    folder: Mapped["Folder | None"] = relationship("Folder", back_populates="notes")
    tags: Mapped[list["Tag"]] = relationship(
        "Tag", secondary=note_tags, back_populates="notes", lazy="selectin"
    )
    history: Mapped[list["History"]] = relationship(
        "History", back_populates="note", cascade="all, delete-orphan",
        order_by="desc(History.created_at)", lazy="selectin",
    )
    favorite: Mapped["Favorite | None"] = relationship(
        "Favorite", back_populates="note", cascade="all, delete-orphan", uselist=False
    )

    __table_args__ = (
        Index("ix_notes_title", "title"),
        Index("ix_notes_status", "status"),
        Index("ix_notes_folder_id", "folder_id"),
        Index("ix_notes_updated_at", "updated_at"),
        Index("ix_notes_is_pinned", "is_pinned"),
    )

    def __repr__(self) -> str:
        return f"<Note id={self.id} title={self.title!r} status={self.status}>"


class Tag(Base):
    """A free-form label that can be attached to many notes."""

    __tablename__ = "tags"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    color: Mapped[str] = mapped_column(String(20), nullable=False, default="#8b5cf6")

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

    notes: Mapped[list["Note"]] = relationship("Note", secondary=note_tags, back_populates="tags")

    __table_args__ = (
        UniqueConstraint("name", name="uq_tag_name"),
        Index("ix_tags_name", "name"),
    )

    def __repr__(self) -> str:
        return f"<Tag id={self.id} name={self.name!r}>"


class Favorite(Base):
    """Explicit favorite marker for a note, with its own timestamp so notes
    can be sorted by 'recently favorited'."""

    __tablename__ = "favorites"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    note_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("notes.id", ondelete="CASCADE"), nullable=False, unique=True
    )
    favorited_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

    note: Mapped["Note"] = relationship("Note", back_populates="favorite")

    __table_args__ = (Index("ix_favorites_note_id", "note_id"),)

    def __repr__(self) -> str:
        return f"<Favorite note_id={self.note_id}>"


class History(Base):
    """Append-only revision history for a note. Every meaningful edit (and
    every AI transformation) writes a snapshot here, enabling undo/audit."""

    __tablename__ = "history"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    note_id: Mapped[str] = mapped_column(String(36), ForeignKey("notes.id", ondelete="CASCADE"), nullable=False)

    title_snapshot: Mapped[str] = mapped_column(String(500), nullable=False)
    content_snapshot: Mapped[str] = mapped_column(Text, nullable=False)
    change_type: Mapped[str] = mapped_column(String(50), nullable=False, default="edit")
    change_summary: Mapped[str | None] = mapped_column(String(255), nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

    note: Mapped["Note"] = relationship("Note", back_populates="history")

    __table_args__ = (
        Index("ix_history_note_id", "note_id"),
        Index("ix_history_created_at", "created_at"),
    )

    def __repr__(self) -> str:
        return f"<History id={self.id} note_id={self.note_id} type={self.change_type}>"
